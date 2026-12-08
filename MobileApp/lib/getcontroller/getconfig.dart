import 'package:get/get.dart';
import 'package:mobile_chaseapp/getcontroller/serviceget/config_service.dart';
import 'package:mobile_chaseapp/model/config_model.dart';

class ConfigserverController extends GetxController {
  final ConfigServer _configservice = ConfigServer();
  var dataModel = Configmodel().obs;
  RxString status_server = "".obs;
  RxString titlename = "".obs;
  RxString detailname = "".obs;
  RxString status_chat = "".obs;

  ConfigData? get currentConfig {
    final data = dataModel.value.data;
    if (data == null || data.isEmpty) {
      return null;
    }

    return data.first;
  }

  Future<bool> getStatusServer() async {
    try {
      final response = await _configservice.fetchConfigserver();
      final data = response.data;
      if (data == null || data.isEmpty) {
        return false;
      }

      dataModel.value = response;
      final config = currentConfig;
      status_server.value = config?.statusServer ?? '';
      titlename.value = config?.titlename ?? '';
      detailname.value = config?.detailName ?? '';
      status_chat.value = config?.statusChat ?? '';
      return true;
    } catch (error) {
      return false;
    }
  }
}
