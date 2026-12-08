import 'dart:io';

import 'package:permission_handler/permission_handler.dart' as permission_lib;

class PermissionHandler {
  static Future<bool> _requestPermission(
      permission_lib.Permission permission) async {
    try {
      final status = await permission.status;
      if (status.isGranted) {
        return true;
      }

      // Always try to request, enabling the OS to decide if it should show rationale or block it.
      // This fixes issues where 'isPermanentlyDenied' might be true prematurely or we want to force a check.
      final newStatus = await permission.request();

      // On iOS, photosAddOnly might return limited, which is effectively granted for saving.
      return newStatus.isGranted || newStatus.isLimited;
    } catch (e) {
      return false;
    }
  }

  static Future<bool> requestStoragePermission() async {
    return _requestPermission(permission_lib.Permission.storage);
  }

  static Future<bool> requestPhotosPermission() async {
    return _requestPermission(permission_lib.Permission.photos);
  }

  static Future<bool> hasPhotosPermission() async {
    try {
      final status = await permission_lib.Permission.photos.status;
      return status.isGranted || status.isLimited;
    } catch (e) {
      return false;
    }
  }

  static Future<bool> requestExternalPermission() async {
    return _requestPermission(permission_lib.Permission.manageExternalStorage);
  }

  static Future<bool> requestSaveImagePermission() async {
    if (Platform.isAndroid) {
      // For Android 13+ (Use Photos/Media)
      // Note: Requesting photos on < 13 might fail or do nothing, so we fallback/check.
      // Ideally we check SDK int but without device_info, we utilize sequential checks.

      // Try Photos permission first (for Android 13+)
      // Check status to avoid unnecessary requests if one is already known?
      // But request() handles avoiding prompt if already granted.

      // Attempt 1: Permission.photos (READ_MEDIA_IMAGES)
      // On older Android, this maps to nothing or returns restricted/denied immediately.
      final photosStatus = await permission_lib.Permission.photos.status;
      if (photosStatus.isGranted) return true;

      // If not granted, we can try requesting it, BUT if we are on <13, we should prioritize Storage.
      // Since we can't easily know version, let's look at Storage first?
      // Storage is the "legacy" one.

      // Let's try this strategy:
      // Request storage. If it works, great.
      // If it is permanently denied (which happens on Android 13 for usage purposes sometimes) OR denied,
      // Then try Photos.

      // Wait, on Android 13, requesting Storage might not show dialog and return denied?
      // Actually, on Android 13, `WRITE_EXTERNAL_STORAGE` returns `denied` (not permanently) but doesn't show dialog?

      // Let's try `Permission.photos` first?
      // No, `Permission.photos` is more specific.

      // Let's try:
      // 1. Check storage status.
      // 2. Check photos status.

      // I'll implement a chained request.
      // If one grants, return true.

      final storageResult =
          await _requestPermission(permission_lib.Permission.storage);
      if (storageResult) return true;

      final photosResult =
          await _requestPermission(permission_lib.Permission.photos);
      if (photosResult) return true;

      return false;
    } else {
      // Revert to using Permission.photos for iOS as per original code behavior.
      return _requestPermission(permission_lib.Permission.photos);
    }
  }

  static Future<bool> openAppSettings() async {
    return permission_lib.openAppSettings();
  }
}
