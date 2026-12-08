class AppEnvironment {
  const AppEnvironment._();

  static const String _configuredApiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://www.cfasia.co.th/backend-mobile/',
  );

  static const String _configuredChatBaseUrl = String.fromEnvironment(
    'CHAT_BASE_URL',
    // ปิดแชทจริงไว้ระหว่างพัฒนาเฉพาะระบบแชท
    // defaultValue: 'https://www.cfasia.co.th/chat-mobile/',
    // Android Emulator ใช้ 10.0.2.2 เพื่อเข้าถึง localhost บนคอมพิวเตอร์
    defaultValue: 'http://10.0.2.2:5700/',
  );

  static String get apiBaseUrl => _normalizeBaseUrl(_configuredApiBaseUrl);

  static String get chatBaseUrl => _normalizeBaseUrl(_configuredChatBaseUrl);

  static Uri get apiBaseUri => Uri.parse(apiBaseUrl);

  static Uri get chatBaseUri => Uri.parse(chatBaseUrl);

  static String _normalizeBaseUrl(String url) {
    final trimmedUrl = url.trim();
    if (trimmedUrl.isEmpty) {
      throw StateError('Base URL cannot be empty.');
    }

    return trimmedUrl.endsWith('/') ? trimmedUrl : '$trimmedUrl/';
  }
}
