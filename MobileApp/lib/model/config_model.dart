class Configmodel {
  List<ConfigData>? data;

  Configmodel({this.data});

  factory Configmodel.fromJson(Map<String, dynamic> json) {
    return Configmodel(
      data: json['data'] != null
          ? (json['data'] as List)
              .map((item) => ConfigData.fromJson(item))
              .toList()
          : null,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'data': data?.map((item) => item.toJson()).toList(),
    };
  }
}

class ConfigData {
  String? id;
  String? titlename;
  String? statusServer;
  String? statusChat;
  String? image;
  String? appVersion;
  int? appBuild;
  String? androidStoreUrl;
  String? iosStoreUrl;
  String? createdAt;
  String? updatedAt;
  int? v;
  String? detailName;

  ConfigData({
    this.id,
    this.titlename,
    this.statusServer,
    this.statusChat,
    this.image,
    this.appVersion,
    this.appBuild,
    this.androidStoreUrl,
    this.iosStoreUrl,
    this.createdAt,
    this.updatedAt,
    this.v,
    this.detailName,
  });

  factory ConfigData.fromJson(Map<String, dynamic> json) {
    return ConfigData(
      id: json['_id'],
      titlename: json['titlename'],
      statusServer: json['status_server'],
      statusChat: json['status_chat'],
      image: json['image'],
      appVersion: json['app_version']?.toString(),
      appBuild: _parseInt(json['app_build']),
      androidStoreUrl: json['android_store_url']?.toString(),
      iosStoreUrl: json['ios_store_url']?.toString(),
      createdAt: json['createdAt'],
      updatedAt: json['updatedAt'],
      v: json['v'],
      detailName: json['detail_name'],
    );
  }

  Map<String, dynamic> toJson() {
    return {
      '_id': id,
      'titlename': titlename,
      'status_server': statusServer,
      'status_chat': statusChat,
      'image': image,
      'app_version': appVersion,
      'app_build': appBuild,
      'android_store_url': androidStoreUrl,
      'ios_store_url': iosStoreUrl,
      'createdAt': createdAt,
      'updatedAt': updatedAt,
      'v': v,
      'detail_name': detailName,
    };
  }

  static int? _parseInt(dynamic value) {
    if (value == null) {
      return null;
    }

    if (value is int) {
      return value;
    }

    return int.tryParse(value.toString());
  }
}
