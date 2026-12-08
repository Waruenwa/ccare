package com.chase.arma

import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.File

class MainActivity : FlutterActivity() {
    companion object {
        private const val DEVICE_SECURITY_CHANNEL = "com.chase.arma/device_security"
        private const val MIN_SUPPORTED_SDK = 30
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

        MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            DEVICE_SECURITY_CHANNEL,
        ).setMethodCallHandler { call, result ->
            when (call.method) {
                "isDeviceCompromised" -> result.success(isDeviceCompromised())
                "isSupportedOsVersion" -> result.success(isSupportedOsVersion())
                else -> result.notImplemented()
            }
        }
    }

    private fun isSupportedOsVersion(): Boolean {
        return android.os.Build.VERSION.SDK_INT >= MIN_SUPPORTED_SDK
    }

    private fun isDeviceCompromised(): Boolean {
        return hasTestKeys() || hasSuBinary() || canExecuteSu()
    }

    private fun hasTestKeys(): Boolean {
        val buildTags = android.os.Build.TAGS ?: return false
        return buildTags.contains("test-keys")
    }

    private fun hasSuBinary(): Boolean {
        val suspiciousPaths = listOf(
            "/system/app/Superuser.apk",
            "/system/xbin/su",
            "/system/bin/su",
            "/sbin/su",
            "/vendor/bin/su",
            "/su/bin/su",
            "/system/bin/.ext/.su",
            "/system/usr/we-need-root/su-backup",
            "/data/local/xbin/su",
            "/data/local/bin/su",
            "/data/local/su",
        )

        return suspiciousPaths.any { File(it).exists() }
    }

    private fun canExecuteSu(): Boolean {
        return try {
            val process = Runtime.getRuntime().exec(arrayOf("/system/xbin/which", "su"))
            process.inputStream.bufferedReader().use { reader ->
                reader.readLine()?.isNotBlank() == true
            }
        } catch (_: Exception) {
            false
        }
    }
}
