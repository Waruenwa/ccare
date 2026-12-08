import 'dart:convert';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:mobile_chaseapp/local_notification.dart';
import 'package:mobile_chaseapp/received_notification.dart';
import 'package:mobile_chaseapp/screen/piccode/pincode.dart';
import 'package:mobile_chaseapp/utils/app_navigator.dart';

class FirebaseCloudMessagingProvider {
  FirebaseCloudMessagingProvider._();

  static FirebaseMessaging get firebaseMessaging => FirebaseMessaging.instance;

  static Future init() async {
    await firebaseMessaging.requestPermission(
      alert: true,
      announcement: false,
      badge: true,
      carPlay: false,
      criticalAlert: true,
      provisional: false,
      sound: true,
    );

    await firebaseMessaging.setForegroundNotificationPresentationOptions(
      alert: true,
      badge: true,
      sound: true,
    );

    FirebaseMessaging.onBackgroundMessage(firebaseMessagingBackgroundHandler);
  }

  static Future<String> get getToken async {
    try {
      // ถ้า getToken คืนค่า null เราก็ให้เป็น '' แทน
      return await firebaseMessaging.getToken() ?? '';
    } catch (e) {
      // ถ้าเด้ง [apns-token-not-set] หรือ error อื่นๆ จะมาจับตรงนี้
      // debugPrint('FCM getToken error: $e');
      return ''; // คืน string ว่าง แทนที่จะให้แอป crash
    }
  }

  static void onFirebaseMessageReceived({VoidCallback? onListen}) {
    FirebaseMessaging.onMessage.listen((RemoteMessage message) {
      RemoteNotification? notification = message.notification;
      AndroidNotification? android = message.notification?.android;
      Map<String, dynamic> data = message.data;

      if (onListen != null) {
        onListen();
      } else {
        // print('this notification');
        if (notification != null && android != null) {
          LocalNotification.showNotification(
            ReceivedNotification(
              id: notification.hashCode,
              title: notification.title,
              body: notification.body,
              payload: jsonEncode(data),
              imageUrl: android.imageUrl,
            ),
          );
        }
      }
    });
  }

  /// Define a top-level named handler which background/terminated messages will call.
  static Future<void> firebaseMessagingBackgroundHandler(
      RemoteMessage message) async {
    // If you're going to use other Firebase services in the background, such as Firestore,
    // make sure you call `initializeApp` before using other Firebase services.
    await Firebase.initializeApp();
  }

  /// Get notification setting for iOS
  static Future<NotificationSettings?> getNotificationSettings() async {
    return await firebaseMessaging.getNotificationSettings();
  }

  /// The default behavior on both Android & iOS is to open the application.
  /// If the application is terminated it will be started,
  /// if it is in the background it will be brought to the foreground.
  /// Depending on the content of a notification,
  /// you may wish to handle the users interaction when the application opens.
  ///
  // It is assumed that all messages contain a data field with the key 'type'
  static Future<void> setupInteractedMessage() async {
    // Terminated-state messages are handled after the navigator is ready.
    FirebaseMessaging.onMessageOpenedApp.listen(_handleMessage);
  }

  /// Listen to firebase push notification click listener
  static void _handleMessage(RemoteMessage message) {
    AppNavigator.pushNamed(
      PinCode.routeName,
      arguments: const PinCodeArgs(
        isGotoNotif: true,
      ),
    );
  }
}
