import 'dart:convert';

class UserInterestData {
  Datum? data;

  UserInterestData({
    this.data,
  });

  factory UserInterestData.fromRawJson(String str) =>
      UserInterestData.fromJson(json.decode(str));

  // String toRawJson() => json.encode(toJson());

  factory UserInterestData.fromJson(Map<String, dynamic> json) =>
      UserInterestData(
        data: json["data"] == null ? null : Datum.fromJson(json["data"]),
      );

  // Map<String, dynamic> toJson() => {
  //       "data": data == null
  //           ? []
  //           : List<dynamic>.from(data!.map((x) => x.toJson())),
  //     };
}

class Datum {
  String? id;
  String? name;
  String? surname;
  String? phone;
  String? idcard;
  String? status;
  String? titleReq;
  String? detail;

  Datum({
    this.id,
    this.name,
    this.surname,
    this.phone,
    this.idcard,
    this.status,
    this.titleReq,
    this.detail,
  });

  factory Datum.fromRawJson(String str) => Datum.fromJson(json.decode(str));

  String toRawJson() => json.encode(toJson());

  factory Datum.fromJson(Map<String, dynamic> json) => Datum(
        id: json["_id"],
        name: json["name"],
        surname: json["surname"],
        phone: json["phone"],
        idcard: json["id_card"],
        status: json["status"],
        titleReq: json["title_req"],
        detail: json["detail"],
      );

  Map<String, dynamic> toJson() => {
        "_id": id,
        "name": name,
        "surname": surname,
        "phone": phone,
        "id_card": idcard,
        "status": status,
        "title_req": titleReq,
        "detail": detail,
      };
}
