import 'dart:convert';
import '../model/respon_user.dart';
import '../services/user_service.dart';

class ProfileController {
  final _userService = UserService();

  UserModel userModel = UserModel();
  UserModel? userModel1;
  int? lastFetchProfileStatusCode;

  Future<UserModel> fetchProfileData() async {
    try {
      var response = await _userService.getProfileUser();
      lastFetchProfileStatusCode = response.statusCode;
      if (response.statusCode == 200) {
        var json = jsonDecode(response.body);
        userModel = UserModel.fromJson(json);
      } else {
// print('getprofile Error');
        userModel = UserModel();
      }
    } catch (e) {
// print('Error: $e');
      userModel = UserModel();
    }

    return userModel;
  }

  Future<UserModel?> fetchProfileData1() async {
    try {
      var response = await _userService.getProfileUser();
      lastFetchProfileStatusCode = response.statusCode;
      // print(response.statusCode);
      if (response.statusCode == 200) {
        var json = jsonDecode(response.body);
        userModel1 = UserModel.fromJson(json);
      } else {
// print('getprofile Error');
        userModel1 = null;
      }
    } catch (e) {
// print('Error: $e');
      lastFetchProfileStatusCode = null;
      userModel1 = null;
    }

    return userModel1;
  }
}
