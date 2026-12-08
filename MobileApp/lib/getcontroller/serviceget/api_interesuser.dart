// import 'package:dio/dio.dart';
// import 'package:mobile_chaseapp/model/respon_interestuser.dart';

// class ApiInteresuser {
//   final Dio _dio = Dio(BaseOptions(
//       baseUrl: "http://18.140.121.108:5500")); // เปลี่ยน URL เป็นของจริง

//   Future<bool> sendUserInterest(Datum data) async {
//     try {
//       Response response = await _dio.post(
//         "/create_interesuser",
//         data: data.toJson(),
//       );
//       return response.statusCode == 200;
//     } catch (e) {
//       print("Error submitting form: $e");
//       return false;
//     }
//   }
// }
