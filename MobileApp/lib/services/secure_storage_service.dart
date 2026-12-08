import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class SecureStorageService {
  // Singleton pattern
  static final SecureStorageService _instance =
      SecureStorageService._internal();

  factory SecureStorageService() {
    return _instance;
  }

  SecureStorageService._internal();

  final FlutterSecureStorage _storage = const FlutterSecureStorage(
    aOptions: AndroidOptions(
      encryptedSharedPreferences: true,
    ),
    iOptions: IOSOptions(
      accessibility: KeychainAccessibility.first_unlock,
    ),
  );

  // Key names
  static const String keyToken = 'token';
  static const String keyIdCard = 'id_card';
  static const String keyUserId = 'user_id';

  // Methods
  Future<void> write(String key, String value) async {
    await _storage.write(key: key, value: value);
  }

  Future<String?> read(String key) async {
    return await _storage.read(key: key);
  }

  Future<void> delete(String key) async {
    await _storage.delete(key: key);
  }

  Future<void> deleteAll() async {
    await _storage.deleteAll();
  }

  // Convenience methods specific to app needs
  Future<void> setToken(String token) async {
    await write(keyToken, token);
  }

  Future<String?> getToken() async {
    return await read(keyToken);
  }

  Future<void> setIdCard(String idCard) async {
    await write(keyIdCard, idCard);
  }

  Future<String?> getIdCard() async {
    return await read(keyIdCard);
  }
}
