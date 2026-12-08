class UserPayment {
  List<Data>? data;

  UserPayment({List<Data>? data}) : data = data ?? [];

  UserPayment.fromJson(Map<String, dynamic> json) {
    final responseData = json["data"];
    data = responseData is List
        ? responseData.map((e) => Data.fromJson(e)).toList()
        : [];
  }

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> dataMap = <String, dynamic>{};
    if (data != null) {
      dataMap["data"] = data?.map((e) => e.toJson()).toList();
    }
    return dataMap;
  }
}

class Data {
  String? payDate;
  String? entry;
  String? customerId;
  String? updatedDate;
  String? updatedTime;
  String? reportAsOf;
  double? payAmount;
  String? receiveDate;
  String? receiptNo;
  Data(
      {this.payDate,
      this.entry,
      this.customerId,
      this.updatedDate,
      this.updatedTime,
      this.reportAsOf,
      this.payAmount,
      this.receiveDate,
      this.receiptNo});

  Data.fromJson(Map<String, dynamic> json) {
    payDate = _stringValue(json["PayDate"]);
    entry = _stringValue(json["Entry"]);
    customerId = _stringValue(json["CustomerID"]);
    updatedDate = _stringValue(json["UpdatedDate"]);
    updatedTime = _stringValue(json["UpdatedTime"]);
    reportAsOf = _stringValue(json["ReportAsOf"]);
    payAmount = _doubleValue(json["PayAmount"]);
    receiveDate = _stringValue(json["ReceiveDate"]);
    receiptNo = _stringValue(json["ReceiptNo"]);
  }

  Map<String, dynamic> toJson() {
    final Map<String, dynamic> dataMap = <String, dynamic>{};
    dataMap["PayDate"] = payDate;
    dataMap["Entry"] = entry;
    dataMap["CustomerID"] = customerId;
    dataMap["UpdatedDate"] = updatedDate;
    dataMap["UpdatedTime"] = updatedTime;
    dataMap["ReportAsOf"] = reportAsOf;
    dataMap["PayAmount"] = payAmount;
    dataMap["ReceiveDate"] = receiveDate;
    dataMap["ReceiptNo"] = receiptNo;
    return dataMap;
  }

  static String? _stringValue(dynamic value) {
    if (value == null) {
      return null;
    }

    final text = value.toString().trim();
    return text.isEmpty ? null : text;
  }

  static double? _doubleValue(dynamic value) {
    if (value == null) {
      return null;
    }

    if (value is num) {
      return value.toDouble();
    }

    return double.tryParse(value.toString().replaceAll(',', '').trim());
  }
}
