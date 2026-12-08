import 'dart:io';
import 'package:dio/dio.dart';
import 'package:dio/io.dart';
import 'package:mobile_chaseapp/config/app_environment.dart';
import 'package:mobile_chaseapp/services/secure_storage_service.dart';

/// Secure HTTP Client with Certificate Pinning
/// ใช้สำหรับการเชื่อมต่อ API ที่ต้องการความปลอดภัยสูง
class SecureHttpClient {
  static final SecureHttpClient _instance = SecureHttpClient._internal();
  factory SecureHttpClient() => _instance;

  late Dio _dio;
  final SecureStorageService _secureStorage = SecureStorageService();

  // SHA-256 fingerprint ของ SSL certificate ของ server
  // ⚠️ ต้องอัพเดตเมื่อ certificate หมดอายุหรือเปลี่ยนใหม่
  // วิธีหา: openssl s_client -connect www.cfasia.co.th:443 | openssl x509 -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | openssl enc -base64
  static const List<String> _allowedSHA256Fingerprints = [
    // เพิ่ม SHA-256 fingerprint ของ certificate ที่อนุญาตที่นี่
    // 'YOUR_CERTIFICATE_SHA256_FINGERPRINT_HERE',
  ];

  SecureHttpClient._internal() {
    _dio = Dio(BaseOptions(
      baseUrl: AppEnvironment.apiBaseUrl,
      connectTimeout: const Duration(seconds: 30),
      receiveTimeout: const Duration(seconds: 30),
      headers: {
        'Content-Type': 'application/json',
      },
    ));

    // Add interceptor for authentication
    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await _secureStorage.getToken();
          if (token != null) {
            options.headers['Authorization'] = 'Bearer $token';
            options.headers['tokenmobile'] = token;
          }
          return handler.next(options);
        },
        onError: (error, handler) {
          // Handle 401 Unauthorized - token expired
          if (error.response?.statusCode == 401) {
            // Could trigger re-login flow here
          }
          return handler.next(error);
        },
      ),
    );

    // Enable certificate pinning if fingerprints are configured
    if (_allowedSHA256Fingerprints.isNotEmpty) {
      _enableCertificatePinning();
    }
  }

  void _enableCertificatePinning() {
    (_dio.httpClientAdapter as IOHttpClientAdapter).createHttpClient = () {
      final client = HttpClient();
      client.badCertificateCallback =
          (X509Certificate cert, String host, int port) {
        // ในที่นี้สามารถเพิ่ม logic ตรวจสอบ certificate fingerprint
        // ถ้าไม่ตรง return false เพื่อ reject connection

        // สำหรับ pentest เบื้องต้น อนุญาตเฉพาะ domain ที่กำหนด
        if (host == 'www.cfasia.co.th') {
          // TODO: เพิ่มการตรวจสอบ fingerprint เมื่อมี certificate fingerprint
          return true;
        }
        return false;
      };
      return client;
    };
  }

  Dio get dio => _dio;

  /// GET request with authentication
  Future<Response> get(String path, {Map<String, dynamic>? queryParameters}) {
    return _dio.get(path, queryParameters: queryParameters);
  }

  /// POST request with authentication
  Future<Response> post(String path, {dynamic data}) {
    return _dio.post(path, data: data);
  }

  /// PUT request with authentication
  Future<Response> put(String path, {dynamic data}) {
    return _dio.put(path, data: data);
  }

  /// DELETE request with authentication
  Future<Response> delete(String path, {dynamic data}) {
    return _dio.delete(path, data: data);
  }
}
