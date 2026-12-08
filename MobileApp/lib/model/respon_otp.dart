import 'dart:convert';

class OtpModel {
  String? id;
  String? phone;
  String? email;
  String? otpProofToken;
  bool? status;

  OtpModel({
    this.id,
    this.phone,
    this.email,
    this.otpProofToken,
    this.status,
  });

  factory OtpModel.fromRawJson(String str) =>
      OtpModel.fromJson(json.decode(str));

  String toRawJson() => json.encode(toJson());

  factory OtpModel.fromJson(Map<String, dynamic> json) => OtpModel(
        id: json["_id"],
        phone: json["phone"],
        email: json["email"],
        otpProofToken: json["otp_proof_token"],
        status: json["status"],
      );

  Map<String, dynamic> toJson() => {
        "_id": id,
        "phone": phone,
        "email": email,
        "otp_proof_token": otpProofToken,
        "status": status,
      };
}
