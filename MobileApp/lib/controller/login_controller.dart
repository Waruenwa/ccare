import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:mobile_chaseapp/model/respon_user.dart';
import 'package:mobile_chaseapp/services/presence_service.dart';
import 'package:mobile_chaseapp/services/secure_storage_service.dart';
import 'package:mobile_chaseapp/utils/key_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../services/user_service.dart';

class LoginController {
  final _userService = UserService();

  UserModel userModel = UserModel();

  TextEditingController id_cardController = TextEditingController();
  TextEditingController deviceController = TextEditingController();

  Future<String> fetchLogin(
    String idCard,
    String? device,
    String? otpProofToken,
  ) async {
    final prefs = await SharedPreferences.getInstance();

    try {
      final response = await _userService.loginUser(
        idCard,
        device,
        otpProofToken,
      );

      if (response.statusCode == 200) {
        final json = jsonDecode(response.body);

        userModel = UserModel.fromJson(json);
        final secureStorage = SecureStorageService();
        await secureStorage.setToken(userModel.token!);
        await secureStorage.write(KeyStorage.uid, userModel.user!.id!);
        await secureStorage.write(KeyStorage.name, userModel.user!.name!);
        await secureStorage.write(KeyStorage.surname, userModel.user!.surname!);
        await secureStorage.write(KeyStorage.email, userModel.user!.email!);
        await secureStorage.setIdCard(userModel.user!.idCard!);

        await prefs.setString(KeyStorage.name, userModel.user!.name!);
        await prefs.setString(KeyStorage.surname, userModel.user!.surname!);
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

      try {
        final json = jsonDecode(response.body);
        if (json is Map<String, dynamic>) {
          final message = json['message']?.toString().trim();
          if (message != null && message.isNotEmpty) {
            return message;
          }
        }
      } catch (_) {}

      return 'ไม่สามารถเข้าสู่ระบบได้ กรุณาลองใหม่อีกครั้ง';
    } catch (_) {
      return 'ไม่สามารถเข้าสู่ระบบได้ กรุณาลองใหม่อีกครั้ง';
    }
  }
}
