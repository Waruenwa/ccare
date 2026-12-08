import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:mobile_chaseapp/model/respon_user.dart';
import 'package:mobile_chaseapp/services/secure_storage_service.dart';

import '../services/user_service.dart';
import '../utils/key_storage.dart';

class UpdateController {
  final _userService = UserService();

  UserModel userModel = UserModel();

  TextEditingController idCardController = TextEditingController();
  TextEditingController phoneController = TextEditingController();
  TextEditingController phoneNewController = TextEditingController();
  TextEditingController emailController = TextEditingController();
  TextEditingController pinController = TextEditingController();
  TextEditingController sentAddressuser = TextEditingController();
  TextEditingController district = TextEditingController();
  TextEditingController subdistrict = TextEditingController();
  TextEditingController provin = TextEditingController();
  TextEditingController postcode = TextEditingController();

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

  Future<String> fetchUpdateProfile({
    String? phone,
    String? email,
    String? pin,
    String? sentAddressuser,
    String? district,
    String? subdistrict,
    String? provin,
    String? postcode,
    String? statusStar,
    String? otpProofToken,
  }) async {
    final storedUid = await SecureStorageService().read(KeyStorage.uid);
    final uid = storedUid?.trim();

    if (uid == null || uid.isEmpty) {
      return 'ไม่พบข้อมูลผู้ใช้ กรุณาเข้าสู่ระบบใหม่อีกครั้ง';
    }

    try {
      final response = await _userService.updateProfile(
        id: uid,
        email: email,
        phone: phone,
        pin: pin,
        sentAddressuser: sentAddressuser,
        district: district,
        subdistrict: subdistrict,
        provin: provin,
        postcode: postcode,
        statusStar: statusStar,
        otpProofToken: otpProofToken,
      );

      if (response.statusCode == 200) {
        final json = jsonDecode(response.body);
        userModel = UserModel.fromJson(json);
        return '';
      }

      return _extractMessage(
        response.body,
        fallback: 'ไม่สามารถอัปเดตข้อมูลได้ กรุณาลองใหม่อีกครั้ง',
      );
    } catch (_) {
      return 'ไม่สามารถอัปเดตข้อมูลได้ กรุณาลองใหม่อีกครั้ง';
    }
  }
}
