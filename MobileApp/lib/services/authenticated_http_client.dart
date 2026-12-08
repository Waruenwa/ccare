import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:mobile_chaseapp/services/secure_storage_service.dart';

class AuthenticatedHttpClient extends http.BaseClient {
  final http.Client _inner = http.Client();
  final SecureStorageService _secureStorage = SecureStorageService();

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    // 1. Get Token from Secure Storage
    final token = await _secureStorage.getToken();

    if (token != null) {
      // 2. Add Standard Authorization Header
      request.headers['Authorization'] = 'Bearer $token';

      // 3. Add Custom Header for Legacy Backend Compatibility
      request.headers['tokenmobile'] = token;
    }

    // 4. Add Replay Protection (Optional but good for Pentest)
    // request.headers['X-Request-Timestamp'] = DateTime.now().toIso8601String();

    // 5. Add Content-Type if not present and not a MultipartRequest
    if (request is! http.MultipartRequest &&
        !request.headers.containsKey('Content-Type')) {
      request.headers['Content-Type'] = 'application/json';
    }

    return _inner.send(request);
  }

  // Helper method for JSON POSTs to save repetition
  Future<http.Response> postJson(String url, Map<String, dynamic> body) async {
    return this.post(
      Uri.parse(url),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode(body),
    );
  }

  // Helper for GET to save parsing
  Future<http.Response> getUri(String url) async {
    return this.get(Uri.parse(url));
  }
}
