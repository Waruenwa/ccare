import 'dart:convert';
import 'package:mobile_chaseapp/model/respon_interestuser.dart';
import 'package:mobile_chaseapp/services/user_service.dart';

class InterestUserController {
  final _userService = UserService();

  Future<UserInterestData?> createInterestUser1({
    required String name,
    required String surname,
    required String phone,
    required String idcard,
    required String titleReq,
    required String detail,
  }) async {
    try {
      // เรียกใช้งาน API เพื่อส่งข้อมูลไป
      var response = await _userService.createInterestUser(
        name: name,
        surname: surname,
        phone: phone,
        titleReq: titleReq,
        detail: detail,
      );

      // print('Response body: ${response.body}');

      // ตรวจสอบสถานะการตอบกลับจาก API
      if (response.statusCode == 200) {
        var json = jsonDecode(response.body); // แปลงข้อมูล JSON
        bool status = json['status']; // ตรวจสอบสถานะ
        if (status) {
          // ถ้าสถานะเป็น true
          UserInterestData interestuser =
              UserInterestData.fromJson(json); // แปลงข้อมูลที่อยู่ใน data
          // print('Success: $interestuser');
          return interestuser; // ส่งคืนข้อมูลที่แปลงเป็น model
        } else {
          // ถ้าสถานะเป็น false
          // print('Request failed with message: ${json['message']}');
          return null;
        }
      } else {
        // ถ้าสถานะไม่ใช่ 200 (สำเร็จ)
        // print('User request error: ${response.statusCode}');
        return null;
      }
    } catch (e) {
      // การจัดการข้อผิดพลาดที่เกิดขึ้น
// print('Error: $e');
      return null;
    }
  }
}
