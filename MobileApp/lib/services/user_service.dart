import 'dart:convert';

import 'base_service.dart';

import 'package:http/http.dart';

class UserService extends BaseService {
  Future<Response> loginUser(
    String idCard,
    String? device,
    String? otpProofToken,
  ) async {
    String url = '${domain}login';

    // Login calls are usually public, but client.postJson is convenient
    // AuthenticatedHttpClient generally handles Auth header if token exists,
    // but for login we typically don't have a token yet, which is fine.
    Response response = await client.postJson(
      url,
      {
        "id_card": idCard,
        "device": device,
        "otp_proof_token": otpProofToken,
      },
    );

    return response;
  }

  Future<Response> requestLoginOtp({
    required String idCard,
  }) async {
    String url = '${domain}request-login-otp';

    Response response = await client.postJson(
      url,
      {
        "id_card": idCard,
      },
    );

    return response;
  }

  Future<Response> verifyLoginOtp({
    required String idCard,
    required String otp,
  }) async {
    String url = '${domain}verify-login-otp';

    Response response = await client.postJson(
      url,
      {
        "id_card": idCard,
        "otp": otp,
      },
    );

    return response;
  }

  Future<Response> registerUser({
    required String gentName,
    required String name,
    required String surName,
    required String idCard,
    required String email,
    required String phone,
    required String yomrub1,
    required String yomrub2,
    required String yomrub3,
    required String yomrub4,
    required String yomrub5,
    String? otpProofToken,
    String? pin,
    String? device,
    String? platform,
  }) async {
    String url = '${domain}register';

    // print('device post: $device');

    // print('device post: $device');

    // Remove client field if you want to use base client, but here we use client.postJson
    Response response = await client.postJson(
      url,
      {
        "gent_name": gentName,
        "name": name,
        "surname": surName,
        "id_card": idCard,
        "email": email,
        "phone": phone,
        "pin": pin,
        "device": device,
        "platform": platform,
        "yomrub1": yomrub1,
        "yomrub2": yomrub2,
        "yomrub3": yomrub3,
        "yomrub4": yomrub4,
        "yomrub5": yomrub5,
        "otp_proof_token": otpProofToken,
      },
    );
    return response;
  }

  Future<Response> getProfileUser() async {
    String url = '${domain}getprofile';
    // Remove manual token passing, AuthenticatedHttpClient handles it via SecureStorage
    // We keep the argument for compatibility but it might not be used if we rely on storage

    return await client.getUri(url);
  }

  Future<Response> updateProfile({
    required String id,
    required String? email,
    required String? phone,
    required String? pin,
    required String? sentAddressuser,
    required String? district,
    required String? subdistrict,
    required String? provin,
    required String? postcode,
    String? statusStar,
    String? otpProofToken,
  }) async {
    String url = '${domain}updateprofile/$id';

    final Map<String, dynamic> body = {};
    if (email != null) {
      body["email"] = email;
    }
    if (phone != null) {
      body["phone"] = phone;
    }
    if (pin != null) {
      body["pin"] = pin;
    }
    if (sentAddressuser != null) {
      body["sent_addressuser"] = sentAddressuser;
      if (district != null) {
        body["district"] = district;
      }
      if (subdistrict != null) {
        body["subdistrict"] = subdistrict;
      }
      if (provin != null) {
        body["provin"] = provin;
      }
      if (postcode != null) {
        body["postcode"] = postcode;
      }
    }
    if (statusStar != null) {
      body["status_star"] = statusStar;
    }
    if (otpProofToken != null && otpProofToken.trim().isNotEmpty) {
      body["otp_proof_token"] = otpProofToken.trim();
    }

    Response response = await client.put(
      Uri.parse(url),
      headers: {"Content-Type": "application/json"},
      body: jsonEncode(body),
    );

    return response;
  }

  Future<Response?> updateUserStar({
    required String id,
    required String? statusStar,
    required String? comment,
    required String? starPoint,
    required String? maidaiHai,
  }) async {
    String url = '${domain}updatestar/$id';

    Response response = await client.put(
      Uri.parse(url),
      headers: {"Content-Type": "application/json"},
      body: jsonEncode({
        "status_star": statusStar,
        "comment": comment,
        "starpoint": starPoint,
        "maihaipoint": maidaiHai,
      }),
    );

    return response;
  }

  Future<Response> getIdCardUser(String idCard) async {
    String url = '${domain}getid_card?id_card=$idCard';

    Response response = await client.getUri(url);

    return response;
  }

  Future<Response> getPhoneUser(String phone) async {
    String url = '${domain}getphone?phone=$phone';

    Response response = await client.getUri(url);

    return response;
  }

  Future<Response> getUserPayment() async {
    String url = '${domain}gethistory_user';
    return await client.getUri(url);
  }

  Future<Response> getAccData() async {
    String url = '${domain}getacc_user';
    return await client.getUri(url);
  }

  Future<Response> getDateServer() async {
    String url = '${domain}getdate_server';

    Response response = await client.getUri(url);
    return response;
  }

  Future<Response> createUserReq({
    required String name,
    required String surName,
    required String noContract,
    required String listReq,
    required String receiveNo,
    String? sentEmailuser,
    String? sentAddressuser,
    String? provin,
    String? district,
    String? subdistrict,
    String? postcode,
    String? other,
  }) async {
    String url = '${domain}create_requser';

    Response response = await client.postJson(url, {
      "name": name,
      "surname": surName,
      "no_contract": noContract,
      "list_req": listReq,
      "receive_no": receiveNo,
      "sent_emailuser": sentEmailuser,
      "sent_addressuser": sentAddressuser,
      "provin": provin,
      "district": district,
      "subdistrict": subdistrict,
      "postcode": postcode,
      "other": other,
    });

    return response;
  }

  Future<Response> getNotify() async {
    String url = '${domain}getnotify';
    return await client.getUri(url);
  }

  Future<Response> updateNotifyPay({
    required String? statusRead,
  }) async {
    try {
      String url = '${domain}updatepaynotify';
      Response response = await client.put(
        Uri.parse(url),
        headers: {
          "Content-Type": "application/json",
          // Token is auto-injected
        },
        body: jsonEncode({"Status_Read": statusRead}),
      );
      return response;
    } catch (e) {
      // print("Error ${e}");
      rethrow;
    }
  }

  Future<Response> getPromotion() async {
    String url = '${domain}promotion';
    return await client.getUri(url);
  }

  Future<Response> getUserAddress() async {
    String url = '${domain}get_requserid';
    return await client.getUri(url);
  }

  Future<Response> getNotifyPromotion() async {
    String url = '${domain}getnotify_id';
    return await client.getUri(url);
  }

  Future<Response> updateNotifyPromotion({
    required String? statusRead,
  }) async {
    try {
      String url = '${domain}updatenotify';
      Response response = await client.put(
        Uri.parse(url),
        headers: {
          "Content-Type": "application/json",
          // Token auto-injected
        },
        body: jsonEncode({"status_read": statusRead}),
      );
      return response;
    } catch (e) {
      // print("Error ${e}");
      rethrow;
    }
  }

  Future<Response> logout(String? device) async {
    String url = '${domain}logout';

    Response response = await client.put(
      Uri.parse(url),
      headers: {
        "Content-Type": "application/json",
        // Token auto-injected
      },
    );
    return response;
  }

  Future<Response> getSaleHome() async {
    String url = '${domain}getsalehome';

    Response response = await client.getUri(url);
    return response;
  }

  Future<Response> getSaleHomeID(String id) async {
    String url = '${domain}getsalehome/$id';

    Response response = await client.getUri(url);
    return response;
  }

  // ส่วน OTP เบอร์และอีเมล
  Future<Response> createPhoneOTP({
    required String phone,
    String? otp,
  }) async {
    String url = '${domain}request-otp';

    Response response = await client.postJson(
      url,
      {
        "phone": phone,
        "otp": otp,
      },
    );
    return response;
  }

  Future<Response> postOTP({
    required String phone,
    required String otp,
  }) async {
    String url = '${domain}verify-otp';
    Response response = await client.postJson(
      url,
      {
        "phone": phone,
        "otp": otp,
      },
    );
    return response;
  }

  Future<Response> createEmailOTP({
    required String email,
    String? otp,
  }) async {
    String url = '${domain}requestmail-otp';

    Response response = await client.postJson(url, {
      "email": email,
      // "otp": otp,
    });
    return response;
  }

  Future<Response> postemailOTP({
    required String email,
    required String otp,
  }) async {
    String url = '${domain}verifymail-otp';
    Response response = await client.postJson(url, {
      "email": email,
      "otp": otp,
    });
    return response;
  }

  // ส่วน OTP เบอร์และอีเมล
  Future<Response> getCompanyname() async {
    String url = '${domain}getcompany';

    Response response = await client.getUri(url);
    return response;
  }

  Future<Response> getCompanyContract() async {
    String url = '${domain}getcompany_contract';

    Response response = await client.getUri(url);
    return response;
  }

  Future<Response> createPayUser({
    String? customerId,
    String? name,
    String? surname,
    String? company,
    String? status,
  }) async {
    String url = '${domain}paymentuser';

    Response response = await client.postJson(url, {
      "customerid": customerId,
      "name": name,
      "surname": surname,
      "company": company,
      "status": status,
    });

    return response;
  }

  Future<Response> createInterestUser({
    String? name,
    String? surname,
    String? phone,
    String? titleReq,
    String? detail,
  }) async {
    String url = '${domain}create_interesuser';

    Response response = await client.postJson(url, {
      "name": name,
      "surname": surname,
      "phone": phone,
      "title_req": titleReq,
      "detail": detail,
    });

    return response;
  }
}
