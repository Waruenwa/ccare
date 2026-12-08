import 'dart:io';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:get/get.dart';
import 'package:mobile_chaseapp/controller/getprofile_controller.dart';
import 'package:mobile_chaseapp/firebase_cloud_messaging_provider.dart';
import 'package:mobile_chaseapp/getcontroller/getconfig.dart';
import 'package:mobile_chaseapp/model/config_model.dart';
import 'package:mobile_chaseapp/model/respon_user.dart';
import 'package:mobile_chaseapp/screen/configserver/configserver.dart';
import 'package:mobile_chaseapp/services/device_security_service.dart';
import 'package:mobile_chaseapp/services/secure_storage_service.dart';
import 'package:mobile_chaseapp/utils/app_navigator.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';

import 'component/bottombar.dart';
import 'screen/login_page/pin_page.dart';
import 'screen/piccode/pincode.dart';
import 'utils/key_storage.dart';

class Loadding extends StatefulWidget {
  static const routeName = 'Loadding';

  const Loadding({super.key});

  @override
  State<Loadding> createState() => _LoaddingState();
}

class _LoaddingState extends State<Loadding> {
  static const String _defaultAndroidStoreUrl =
      'https://play.google.com/store/apps/details?id=com.chase.arma';
  static const String _defaultIosStoreUrl =
      'https://apps.apple.com/th/app/id6472656294';

  final ProfileController _profileController = ProfileController();
  final ConfigserverController _configserverController =
      Get.find<ConfigserverController>();
  final DeviceSecurityService _deviceSecurityService = DeviceSecurityService();

  @override
  void initState() {
    super.initState();
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    await _loadConfig();
    await Future.delayed(const Duration(seconds: 4));

    final RemoteMessage? message = await FirebaseCloudMessagingProvider
        .firebaseMessaging
        .getInitialMessage();
    if (!mounted) {
      return;
    }

    final serverStatus =
        _configserverController.status_server.value.trim().toUpperCase();
    if (serverStatus == 'Y' || serverStatus == 'YES') {
      Get.offAll(() => const ConfigScreen());
      return;
    }

    if (message != null) {
      return;
    }

    final updateUrl = await _getRequiredUpdateUrl();
    if (!mounted) {
      return;
    }

    if (updateUrl != null) {
      _showUpdateDialog(updateUrl);
      return;
    }

    final isDeviceCompromised =
        await _deviceSecurityService.isDeviceCompromised();
    if (!mounted) {
      return;
    }

    if (isDeviceCompromised) {
      _showDeviceSecurityDialog();
      return;
    }

    await _continueToApp();
  }

  Future<void> _loadConfig() async {
    if (_configserverController.dataModel.value.data != null) {
      return;
    }

    try {
      await _configserverController.getStatusServer();
    } catch (_) {
      return;
    }
  }

  Future<void> _continueToApp() async {
    final prefs = await SharedPreferences.getInstance();
    final isFirstRun = prefs.getBool('is_first_run') ?? true;
    if (isFirstRun) {
      await SecureStorageService().deleteAll();
      await prefs.setBool('is_first_run', false);
    }

    final token = await SecureStorageService().getToken();
    final pin = await SecureStorageService().read(KeyStorage.pin);

    if (!mounted) {
      return;
    }

    if (token == null) {
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(
          builder: (context) => const Bottombar(),
        ),
      );
      return;
    }

    final UserModel? userModel = await _profileController.fetchProfileData1();
    if (!mounted) {
      return;
    }

    if (userModel == null) {
      if (pin == null) {
        await SecureStorageService().deleteAll();
        if (!mounted) {
          return;
        }
        Navigator.pushReplacement(
          context,
          MaterialPageRoute(
            builder: (context) => const Pin_page(onBack: false),
          ),
        );
        return;
      }

      await SecureStorageService().deleteAll();
      await prefs.clear();
      if (!mounted) {
        return;
      }
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(
          builder: (context) => const Bottombar(),
        ),
      );
      return;
    }

    if (pin == null) {
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(
          builder: (context) => const Pin_page(onBack: false),
        ),
      );
      return;
    }

    AppNavigator.pushReplacementNamed(
      PinCode.routeName,
      arguments: const PinCodeArgs(isGotoNotif: false),
    );
  }

  void _showDeviceSecurityDialog() {
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (context) {
        return PopScope(
          canPop: false,
          child: AlertDialog(
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(15),
            ),
            title: const Text(
              'Unsupported Device',
              textAlign: TextAlign.center,
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
            ),
            content: const Text(
              'This app cannot run on rooted or jailbroken devices.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 16),
            ),
            actions: [
              Center(
                child: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFF305553),
                    foregroundColor: Colors.white,
                  ),
                  onPressed: () => SystemNavigator.pop(),
                  child: const Text('Close App'),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  ConfigData? _getCurrentConfig() => _configserverController.currentConfig;

  Future<Uri?> _getRequiredUpdateUrl() async {
    try {
      final config = _getCurrentConfig();
      if (config == null) {
        return null;
      }

      final requiredVersion = (config.appVersion ?? '').trim();
      final requiredBuild = config.appBuild ?? 0;
      if (requiredVersion.isEmpty && requiredBuild <= 0) {
        return null;
      }

      final packageInfo = await PackageInfo.fromPlatform();
      final currentVersion = packageInfo.version;
      final currentBuild = int.tryParse(packageInfo.buildNumber) ?? 0;

      if (!_isUpdateRequired(
        currentVersion,
        currentBuild,
        requiredVersion,
        requiredBuild,
      )) {
        return null;
      }

      final configuredUrl = Platform.isAndroid
          ? (config.androidStoreUrl ?? '').trim()
          : (config.iosStoreUrl ?? '').trim();
      final fallbackUrl =
          Platform.isAndroid ? _defaultAndroidStoreUrl : _defaultIosStoreUrl;
      final targetUrl = configuredUrl.isNotEmpty ? configuredUrl : fallbackUrl;

      return Uri.tryParse(targetUrl);
    } catch (e) {
      debugPrint('Error checking version: $e');
      return null;
    }
  }

  bool _isUpdateRequired(
    String currentVersion,
    int currentBuild,
    String requiredVersion,
    int requiredBuild,
  ) {
    if (requiredVersion.trim().isEmpty) {
      return requiredBuild > 0 && currentBuild < requiredBuild;
    }

    final versionComparison =
        _compareVersionStrings(currentVersion, requiredVersion);
    if (versionComparison < 0) {
      return true;
    }

    if (versionComparison > 0) {
      return false;
    }

    if (requiredBuild <= 0) {
      return false;
    }

    return currentBuild < requiredBuild;
  }

  int _compareVersionStrings(String currentVersion, String requiredVersion) {
    final currentParts = currentVersion
        .split('.')
        .map((part) => int.tryParse(part) ?? 0)
        .toList();
    final requiredParts = requiredVersion
        .split('.')
        .map((part) => int.tryParse(part) ?? 0)
        .toList();
    final maxLength = currentParts.length > requiredParts.length
        ? currentParts.length
        : requiredParts.length;

    for (int index = 0; index < maxLength; index++) {
      final currentPart = index < currentParts.length ? currentParts[index] : 0;
      final requiredPart =
          index < requiredParts.length ? requiredParts[index] : 0;

      if (currentPart < requiredPart) {
        return -1;
      }

      if (currentPart > requiredPart) {
        return 1;
      }
    }

    return 0;
  }

  void _showUpdateDialog(Uri storeUrl) {
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (context) {
        return PopScope(
          canPop: false,
          child: AlertDialog(
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(15),
            ),
            title: const Text(
              'Update Required',
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
              textAlign: TextAlign.center,
            ),
            content: const Text(
              'A newer app version is available. Please update before continuing.',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.bold,
              ),
            ),
            actions: [
              Center(
                child: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFF305553),
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(
                      horizontal: 30,
                      vertical: 10,
                    ),
                  ),
                  onPressed: () => _launchURL(storeUrl),
                  child: const Text('Update Now'),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Future<void> _launchURL(Uri url) async {
    try {
      final launched =
          await launchUrl(url, mode: LaunchMode.externalApplication);
      if (!launched) {
        await launchUrl(url, mode: LaunchMode.platformDefault);
      }
    } catch (e) {
      debugPrint('Error launching URL: $e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.of(context).size.width;
    final height = MediaQuery.of(context).size.height;

    return Scaffold(
      body: Stack(
        children: [
          Container(
            color: const Color(0xFF305553),
            width: width,
            height: height,
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Image.asset(
                  'assets/image/Armaload.gif',
                  fit: BoxFit.cover,
                  height: height * 0.25.h,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
