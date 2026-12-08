import 'package:flutter/services.dart';

class DeviceSecurityService {
  static const MethodChannel _channel =
      MethodChannel('com.chase.arma/device_security');

  Future<bool> isDeviceCompromised() async {
    try {
      final result = await _channel.invokeMethod<bool>('isDeviceCompromised');
      return result ?? false;
    } on PlatformException {
      return false;
    } on MissingPluginException {
      return false;
    }
  }
}
