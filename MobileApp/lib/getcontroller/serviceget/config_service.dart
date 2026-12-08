import 'package:dio/dio.dart';
import 'package:mobile_chaseapp/services/base_service.dart';
import 'package:mobile_chaseapp/model/config_model.dart';

class ConfigServer {
  static final ConfigServer _singleton = ConfigServer._internal();
  final _baseService = BaseService();

  factory ConfigServer() {
    return _singleton;
  }
  ConfigServer._internal();

  Future<Configmodel> fetchConfigserver() async {
    final response = await Dio().get(
      '${_baseService.domain}getdata_config',
      options: Options(
        sendTimeout: const Duration(seconds: 10),
        receiveTimeout: const Duration(seconds: 10),
      ),
    );

    if (response.statusCode != 200 || response.data is! Map<String, dynamic>) {
      throw StateError('Invalid config server response');
    }

    return Configmodel.fromJson(response.data as Map<String, dynamic>);
  }
}
