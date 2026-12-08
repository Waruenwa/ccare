import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_chaseapp/services/base_service.dart';

void main() {
  test('chat files use the configured endpoint on emulator and device', () {
    final service = BaseService();
    final expected = '${service.chatUploadBaseUrl}image.png';
    expect(service.resolveChatImageUrl('image.png'), expected);
    expect(
        service
            .resolveChatImageUrl('http://localhost:5700/upload/img/image.png'),
        expected);
    expect(
        service.resolveChatImageUrl(
            'https://www.cfasia.co.th/chat/upload/img/image.png'),
        expected);
    expect(
        service.resolveChatImageUrl(
            'https://www.cfasia.co.th/chat-mobile/upload/img/image.png'),
        expected);
    const unrelated = 'https://example.com/files/image.png';
    expect(service.resolveChatImageUrl(unrelated), unrelated);
  });
}
