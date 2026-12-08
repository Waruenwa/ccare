import 'dart:convert';

import '../model/respon_payment.dart';
import '../services/user_service.dart';

class PaymentController {
  final _userService = UserService();
  UserPayment userPayment = UserPayment();

  Future<UserPayment> fetchPaymentData() async {
    userPayment = UserPayment();

    try {
      var response = await _userService.getUserPayment();

      if (response.statusCode == 200) {
        var json = jsonDecode(response.body);
        userPayment = UserPayment.fromJson(json);
      } else {
        //print('getpayment Error');
        userPayment = UserPayment();
      }
    } catch (e) {
      //print('Error: $e');
      userPayment = UserPayment();
    }
    return userPayment;
  }
}
