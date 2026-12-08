import 'dart:math';

import 'package:mobile_chaseapp/utils/key_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

class InstallationIdService {
  static final InstallationIdService _instance =
      InstallationIdService._internal();

  factory InstallationIdService() => _instance;

  InstallationIdService._internal();

  String? _cachedId;

  Future<String> getOrCreate() async {
    if (_cachedId != null) {
      return _cachedId!;
    }

    final prefs = await SharedPreferences.getInstance();
    final storedId = prefs.getString(KeyStorage.installationId);
    if (storedId != null && storedId.isNotEmpty) {
      _cachedId = storedId;
      return storedId;
    }

    final generatedId = _generateUuidV4();
    await prefs.setString(KeyStorage.installationId, generatedId);
    _cachedId = generatedId;
    return generatedId;
  }

  String _generateUuidV4() {
    final random = Random.secure();
    final bytes = List<int>.generate(16, (_) => random.nextInt(256));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;

    final hex = bytes.map((byte) => byte.toRadixString(16).padLeft(2, '0'));
    final value = hex.join();
    return '${value.substring(0, 8)}-'
        '${value.substring(8, 12)}-'
        '${value.substring(12, 16)}-'
        '${value.substring(16, 20)}-'
        '${value.substring(20)}';
  }
}
