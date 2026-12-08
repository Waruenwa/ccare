import 'dart:async';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_chaseapp/services/chat_send_service.dart';

void main() {
  test('offline sends fail without buffering or emitting', () async {
    var emissions = 0;
    final service = ChatSendService(
        isConnected: () => false,
        emit: (_, __) {
          emissions++;
        });
    await expectLater(service.send({'message': 'test'}), throwsException);
    expect(emissions, 0);
  });

  test('send waits for saved acknowledgement and ignores duplicate ack',
      () async {
    late void Function(dynamic) reply;
    var completed = false;
    final service = ChatSendService(
        isConnected: () => true,
        emit: (_, acknowledge) {
          reply = acknowledge;
        });
    final result = service.send({'message': 'test'}).then((value) {
      completed = true;
      return value;
    });
    await Future<void>.delayed(Duration.zero);
    expect(completed, false);
    reply({
      'ok': true,
      'message': {'_id': 'saved', 'message': 'test'}
    });
    reply({'ok': false, 'error': 'late duplicate'});
    expect((await result)['_id'], 'saved');
  });

  test('rejection and malformed success never report a saved message',
      () async {
    for (final response in [
      {'ok': false, 'error': 'save failed'},
      {
        'ok': true,
        'message': {'message': 'missing ID'}
      },
    ]) {
      final service = ChatSendService(
          isConnected: () => true,
          emit: (_, reply) {
            reply(response);
          });
      await expectLater(service.send({}), throwsException);
    }
  });

  test('timeout is unknown, late ack is ignored, and no automatic retry occurs',
      () async {
    late void Function(dynamic) reply;
    var emissions = 0;
    final service = ChatSendService(
        isConnected: () => true,
        timeout: const Duration(milliseconds: 5),
        emit: (_, acknowledge) {
          emissions++;
          reply = acknowledge;
        });
    await expectLater(service.send({}), throwsA(isA<TimeoutException>()));
    reply({
      'ok': true,
      'message': {'_id': 'saved'}
    });
    await Future<void>.delayed(Duration.zero);
    expect(emissions, 1);
  });
}
