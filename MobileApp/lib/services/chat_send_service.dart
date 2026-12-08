import 'dart:async';

typedef ChatEmitter = void Function(
  Map<String, dynamic> payload,
  void Function(dynamic response) acknowledge,
);

/// Confirms persistence only. A timeout has an unknown outcome and is never
/// retried automatically until the backend supports durable idempotency keys.
class ChatSendService {
  ChatSendService({
    required this.isConnected,
    required this.emit,
    this.timeout = const Duration(seconds: 15),
  });

  final bool Function() isConnected;
  final ChatEmitter emit;
  final Duration timeout;

  Future<Map<String, dynamic>> send(Map<String, dynamic> payload) async {
    if (!isConnected()) {
      throw Exception('ยังไม่ได้เชื่อมต่อแชท กรุณารอแล้วลองใหม่');
    }
    final completion = Completer<Map<String, dynamic>>();
    try {
      emit(payload, (response) {
        if (completion.isCompleted) return;
        if (response is Map &&
            response['ok'] == true &&
            response['message'] is Map &&
            response['message']['_id'] is String) {
          completion
              .complete(Map<String, dynamic>.from(response['message'] as Map));
        } else {
          completion.completeError(Exception(
            response is Map && response['error'] is String
                ? response['error']
                : 'เซิร์ฟเวอร์ยังไม่ยืนยันการบันทึกข้อความ',
          ));
        }
      });
    } catch (error) {
      if (!completion.isCompleted) completion.completeError(error);
    }
    return completion.future.timeout(timeout, onTimeout: () {
      // Complete the original future too, so a late acknowledgement is ignored.
      final error = TimeoutException(
        'ยังไม่ทราบผลการส่ง กรุณาโหลดประวัติตรวจสอบก่อนส่งซ้ำ',
      );
      if (!completion.isCompleted) completion.completeError(error);
      throw error;
    });
  }
}
