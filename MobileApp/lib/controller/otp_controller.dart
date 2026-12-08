import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:mobile_chaseapp/model/respon_otp.dart';
import 'package:mobile_chaseapp/services/user_service.dart';

class CreateOTPController {
  static const String defaultLoginMaskedPhone = 'xxx-xxx-xxxx';

  final _userService = UserService();

  OtpModel otpModel = OtpModel();
  String? otpProofToken;
  String? loginMaskedPhone;

  TextEditingController phoneOtpController = TextEditingController();
  TextEditingController emailOtpController = TextEditingController();
  TextEditingController otpController = TextEditingController();

  String _extractMessage(dynamic body, {required String fallback}) {
    try {
      final json = jsonDecode(body);
      if (json is Map<String, dynamic>) {
        final message = json['message']?.toString().trim();
        if (message != null && message.isNotEmpty) {
          return message;
        }
      }
    } catch (_) {}
    return fallback;
  }

  String? _extractMaskedPhone(dynamic body) {
    if (body is! Map<String, dynamic>) {
      return null;
    }

    final rootMaskedPhone = body['masked_phone']?.toString().trim();
    if (rootMaskedPhone != null && rootMaskedPhone.isNotEmpty) {
      return rootMaskedPhone;
    }

    final data = body['data'];
    if (data is! Map<String, dynamic>) {
      return null;
    }

    final nestedMaskedPhone = data['masked_phone']?.toString().trim();
    if (nestedMaskedPhone != null && nestedMaskedPhone.isNotEmpty) {
      return nestedMaskedPhone;
    }

    return null;
  }

  String? _validatedProofToken(OtpModel model) {
    final token = model.otpProofToken?.trim();
    if (model.status == true && token != null && token.isNotEmpty) {
      return token;
    }
    return null;
  }

  Future<String> createPhoneOTP({
    required String phone,
    String? otp,
  }) async {
    try {
      final response = await _userService.createPhoneOTP(
        phone: phone,
        otp: otp,
      );
      if (response.statusCode == 200) {
        final json = jsonDecode(response.body);
        otpModel = OtpModel.fromJson(json);
        otpProofToken = null;
        loginMaskedPhone = null;
        return '';
      }

      otpModel = OtpModel();
      otpProofToken = null;
      loginMaskedPhone = null;
      return _extractMessage(
        response.body,
        fallback: 'กรุณากรอกข้อมูลที่อยู่ให้ถูกต้อง',
      );
    } catch (_) {
      otpModel = OtpModel();
      otpProofToken = null;
      loginMaskedPhone = null;
      return 'เกิดข้อผิดพลาดในระบบ';
    }
  }

  Future<String> requestLoginOtpByIdCard({
    required String idCard,
  }) async {
    try {
      final response = await _userService.requestLoginOtp(idCard: idCard);
      if (kDebugMode) {
        debugPrint(
          'requestLoginOtpByIdCard status=${response.statusCode}',
        );
      }
      if (response.statusCode == 200) {
        final json = jsonDecode(response.body);
        final maskedPhone = _extractMaskedPhone(json);
        if (kDebugMode) {
          debugPrint(
            'requestLoginOtpByIdCard parsed masked_phone=${maskedPhone ?? "(null)"}',
          );
        }
        loginMaskedPhone = maskedPhone ?? defaultLoginMaskedPhone;
        otpProofToken = null;
        otpModel = OtpModel();
        return '';
      }

      otpModel = OtpModel();
      otpProofToken = null;
      loginMaskedPhone = null;
      return _extractMessage(
        response.body,
        fallback: 'ไม่สามารถส่ง OTP ได้ กรุณาลองใหม่อีกครั้ง',
      );
    } catch (_) {
      otpModel = OtpModel();
      otpProofToken = null;
      loginMaskedPhone = null;
      return 'ไม่สามารถส่ง OTP ได้ กรุณาลองใหม่อีกครั้ง';
    }
  }

  Future<String> getOTP({
    required String phone,
    String? otp,
  }) async {
    try {
      final response = await _userService.postOTP(
        phone: phone,
        otp: otp ?? '',
      );
      if (response.statusCode == 200) {
        final json = jsonDecode(response.body);
        otpModel = OtpModel.fromJson(json);
        final proofToken = _validatedProofToken(otpModel);
        if (proofToken != null) {
          otpProofToken = proofToken;
          return 'true';
        }

        otpModel = OtpModel();
        otpProofToken = null;
        return _extractMessage(
          response.body,
          fallback: 'ไม่สามารถยืนยัน OTP ได้ กรุณาลองใหม่อีกครั้ง',
        );
      }

      otpModel = OtpModel();
      otpProofToken = null;
      return _extractMessage(
        response.body,
        fallback: 'กรุณากรอกข้อมูลที่อยู่ให้ถูกต้อง',
      );
    } catch (_) {
      otpModel = OtpModel();
      otpProofToken = null;
      return 'เกิดข้อผิดพลาดในระบบ';
    }
  }

  Future<String> verifyLoginOtpByIdCard({
    required String idCard,
    String? otp,
  }) async {
    try {
      final response = await _userService.verifyLoginOtp(
        idCard: idCard,
        otp: otp ?? '',
      );
      if (kDebugMode) {
        debugPrint(
          'verifyLoginOtpByIdCard status=${response.statusCode}',
        );
      }
      if (response.statusCode == 200) {
        final json = jsonDecode(response.body);
        otpModel = OtpModel.fromJson(json);
        final proofToken = _validatedProofToken(otpModel);
        if (proofToken != null) {
          otpProofToken = proofToken;
          loginMaskedPhone = _extractMaskedPhone(json) ?? loginMaskedPhone;
          if (kDebugMode) {
            debugPrint(
              'verifyLoginOtpByIdCard parsed masked_phone=${loginMaskedPhone ?? "(null)"}',
            );
          }
          return 'true';
        }

        otpModel = OtpModel();
        otpProofToken = null;
        return _extractMessage(
          response.body,
          fallback: 'ไม่สามารถยืนยัน OTP ได้ กรุณาลองใหม่อีกครั้ง',
        );
      }

      otpModel = OtpModel();
      otpProofToken = null;
      return _extractMessage(
        response.body,
        fallback: 'กรุณากรอกข้อมูลที่อยู่ให้ถูกต้อง',
      );
    } catch (_) {
      otpModel = OtpModel();
      otpProofToken = null;
      return 'เกิดข้อผิดพลาดในระบบ';
    }
  }

  Future<String> createEmailOTP({
    required String email,
    String? otp,
  }) async {
    try {
      final response = await _userService.createEmailOTP(
        email: email,
      );
      if (response.statusCode == 200) {
        final json = jsonDecode(response.body);
        otpModel = OtpModel.fromJson(json);
        otpProofToken = null;
        return otpModel.email ?? '';
      }

      otpModel = OtpModel();
      otpProofToken = null;
      return _extractMessage(
        response.body,
        fallback: 'กรุณากรอกข้อมูลที่อยู่ให้ถูกต้อง',
      );
    } catch (_) {
      otpModel = OtpModel();
      otpProofToken = null;
      return 'เกิดข้อผิดพลาดในระบบ';
    }
  }

  Future<String> getemailOTP({
    required String email,
    String? otp,
  }) async {
    try {
      final response = await _userService.postemailOTP(
        email: email,
        otp: otp ?? '',
      );
      if (response.statusCode == 200) {
        final json = jsonDecode(response.body);
        otpModel = OtpModel.fromJson(json);
        final proofToken = _validatedProofToken(otpModel);
        if (proofToken != null) {
          otpProofToken = proofToken;
          return 'true';
        }

        otpModel = OtpModel();
        otpProofToken = null;
        return _extractMessage(
          response.body,
          fallback: 'ไม่สามารถยืนยัน OTP ได้ กรุณาลองใหม่อีกครั้ง',
        );
      }

      otpModel = OtpModel();
      otpProofToken = null;
      return _extractMessage(
        response.body,
        fallback: 'กรุณากรอกข้อมูลที่อยู่ให้ถูกต้อง',
      );
    } catch (_) {
      otpModel = OtpModel();
      otpProofToken = null;
      return 'เกิดข้อผิดพลาดในระบบ';
    }
  }
}
