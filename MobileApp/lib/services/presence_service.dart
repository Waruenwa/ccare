import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:mobile_chaseapp/services/base_service.dart';
import 'package:mobile_chaseapp/services/installation_id_service.dart';
import 'package:mobile_chaseapp/services/secure_storage_service.dart';

class PresenceService {
  static final PresenceService _instance = PresenceService._internal();

  factory PresenceService() => _instance;

  PresenceService._internal();

  static const Duration _heartbeatInterval = Duration(seconds: 30);

  final BaseService _baseService = BaseService();
  final InstallationIdService _installationIdService = InstallationIdService();
  final SecureStorageService _secureStorage = SecureStorageService();

  Timer? _heartbeatTimer;
  Future<void>? _pendingRequest;
  bool _isForeground = false;

  Future<void> start() async {
    _isForeground = true;
    await sendOnline();
    _startHeartbeat();
  }

  Future<void> sendOnline() => _sendStatus('online');

  Future<void> stop() async {
    if (!_isForeground) {
      return;
    }

    _isForeground = false;
    _heartbeatTimer?.cancel();
    _heartbeatTimer = null;
    await _sendStatus('offline');
  }

  void dispose() {
    _heartbeatTimer?.cancel();
    _heartbeatTimer = null;
  }

  void _startHeartbeat() {
    _heartbeatTimer?.cancel();
    _heartbeatTimer = Timer.periodic(
      _heartbeatInterval,
      (_) => _sendStatus('online'),
    );
  }

  Future<void> _sendStatus(String status) async {
    final token = await _secureStorage.getToken();
    if (token == null || token.isEmpty) {
      return;
    }

    final request = (_pendingRequest ?? Future<void>.value())
        .then((_) => _postStatus(status));
    _pendingRequest = request;
    try {
      await request;
    } finally {
      if (identical(_pendingRequest, request)) {
        _pendingRequest = null;
      }
    }
  }

  Future<void> _postStatus(String status) async {
    try {
      final deviceId = await _installationIdService.getOrCreate();
      final response = await _baseService.client.postJson(
        '${_baseService.domain}user/presence',
        {
          'status': status,
          'device_id': deviceId,
        },
      ).timeout(const Duration(seconds: 10));

      if (response.statusCode < 200 || response.statusCode >= 300) {
        debugPrint(
          'Presence update failed: ${response.statusCode} '
          '${_responseMessage(response.body)}',
        );
      }
    } catch (error) {
      debugPrint('Presence update failed: $error');
    }
  }

  String _responseMessage(String body) {
    try {
      final decoded = jsonDecode(body);
      if (decoded is Map<String, dynamic>) {
        return decoded['message']?.toString() ?? body;
      }
    } catch (_) {}
    return body;
  }
}
