import 'dart:convert';

import 'package:http/http.dart';
import 'package:mobile_chaseapp/model/respon_user.dart';

import '../services/user_service.dart';

class LogoutController {
  final _userService = UserService();

  UserModel userModel = UserModel();

  Future<bool> logout({
    String? device,
  }) async {
    try {
      final Response response = await _userService.logout(device);
      if (response.statusCode == 200) {
        json.decode(response.body);
        return true;
      }

      return false;
    } catch (_) {
      return false;
    }
  }
}
