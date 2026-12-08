import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:mobile_chaseapp/utils/key_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../model/respon_user.dart';
import '../services/presence_service.dart';
import '../services/secure_storage_service.dart';
import '../services/user_service.dart';

class RegisterController {
  final _userService = UserService();
  final _secureStorage = SecureStorageService();

  UserModel userModel = UserModel();
  TextEditingController gentnameController = TextEditingController();
  TextEditingController nameController = TextEditingController();
  TextEditingController surnameController = TextEditingController();
  TextEditingController idCardController = TextEditingController();
  TextEditingController emailController = TextEditingController();
  TextEditingController phoneController = TextEditingController();
  TextEditingController pinController = TextEditingController();
  TextEditingController deviceController = TextEditingController();

  Future<String> fetchRegisterUser({
    required String gentname,
    required String name,
    required String surname,
    required String idCard,
    required String email,
    required String phone,
    required String yomrub1,
    required String yomrub2,
    required String yomrub3,
    required String yomrub4,
    required String yomrub5,
    String? otpProofToken,
    String? device,
    String? platform,
    String? pin,
  }) async {
    final prefs = await SharedPreferences.getInstance();

    try {
      final response = await _userService.registerUser(
        gentName: gentname,
        name: name,
        surName: surname,
        idCard: idCard,
        email: email,
        phone: phone,
        pin: pin,
        device: device,
        platform: platform,
        yomrub1: yomrub1,
        yomrub2: yomrub2,
        yomrub3: yomrub3,
        yomrub4: yomrub4,
        yomrub5: yomrub5,
        otpProofToken: otpProofToken,
      );

      if (response.statusCode == 200) {
        final json = jsonDecode(response.body);
        userModel = UserModel.fromJson(json);

        await _secureStorage.setToken(userModel.token!);
        await _secureStorage.write(KeyStorage.uid, userModel.user!.id!);
        await prefs.setString(KeyStorage.name, userModel.user!.name!);
        await prefs.setString(KeyStorage.surname, userModel.user!.surname!);
        await prefs.setString(KeyStorage.email, userModel.user!.email!);
        await _secureStorage.setIdCard(userModel.user!.idCard!);
        await prefs.setString(
          KeyStorage.typeCustomer,
          userModel.user!.typeCustomer!,
        );
        await prefs.setString(
          KeyStorage.statusStar,
          userModel.user!.statusStar!,
        );
        await PresenceService().start();

        return '';
      }

      userModel = UserModel();
      try {
        final json = jsonDecode(response.body);
        if (json is Map<String, dynamic>) {
          final message = json['message']?.toString().trim();
          if (message != null && message.isNotEmpty) {
            return message;
          }
        }
      } catch (_) {}

      return 'ไม่สามารถสมัครสมาชิกได้ กรุณาลองใหม่อีกครั้ง';
    } catch (_) {
      userModel = UserModel();
      return 'ไม่สามารถสมัครสมาชิกได้ กรุณาลองใหม่อีกครั้ง';
    }
  }
}
