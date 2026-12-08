import UIKit
import Flutter
import GoogleMaps
import MachO

@main
@objc class AppDelegate: FlutterAppDelegate {
    private let deviceSecurityChannel = "com.chase.arma/device_security"
    private let mapsConfigChannel = "com.chase.arma/maps_config"
    private let minimumSupportedIosMajorVersion = 16
    var backgroundUpdateTask: UIBackgroundTaskIdentifier = .invalid
    
  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    if let mapsApiKey = resolvedGoogleMapsApiKey() {
        GMSServices.provideAPIKey(mapsApiKey)
    }
    GeneratedPluginRegistrant.register(with: self)
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  // With UIScene, the storyboard creates the controller after app launch.
  func configurePlatformChannels(for controller: FlutterViewController) {
        let securityChannel = FlutterMethodChannel(
            name: deviceSecurityChannel,
            binaryMessenger: controller.binaryMessenger
        )
        securityChannel.setMethodCallHandler { [weak self] call, result in
            switch call.method {
            case "isDeviceCompromised":
                result(self?.isDeviceCompromised() ?? true)
            case "isSupportedOsVersion":
                result(self?.isSupportedOsVersion() ?? false)
            default:
                result(FlutterMethodNotImplemented)
            }
        }

        let mapsChannel = FlutterMethodChannel(
            name: mapsConfigChannel,
            binaryMessenger: controller.binaryMessenger
        )
        mapsChannel.setMethodCallHandler { [weak self] call, result in
            switch call.method {
            case "isGoogleMapsConfigured":
                result(self?.resolvedGoogleMapsApiKey() != nil)
            default:
                result(FlutterMethodNotImplemented)
            }
        }
  }
    
   func endBackgroundUpdateTask() {
      guard self.backgroundUpdateTask != .invalid else { return }
      UIApplication.shared.endBackgroundTask(self.backgroundUpdateTask)
      self.backgroundUpdateTask = UIBackgroundTaskIdentifier.invalid
    }
    
   override func applicationWillResignActive(_ application: UIApplication) {
       guard self.backgroundUpdateTask == .invalid else { return }
       self.backgroundUpdateTask = UIApplication.shared.beginBackgroundTask(expirationHandler: {
           self.endBackgroundUpdateTask()
       })
    }
    
     override func applicationDidBecomeActive(_ application: UIApplication) {
        self.endBackgroundUpdateTask()
    }

    private func isSupportedOsVersion() -> Bool {
        let version = ProcessInfo.processInfo.operatingSystemVersion
        return version.majorVersion >= minimumSupportedIosMajorVersion
    }

    private func resolvedGoogleMapsApiKey() -> String? {
        guard let rawValue = Bundle.main.object(forInfoDictionaryKey: "GOOGLE_MAPS_API_KEY") as? String else {
            return nil
        }

        let trimmedValue = rawValue.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmedValue.isEmpty || trimmedValue.contains("$(") {
            return nil
        }

        return trimmedValue
    }

    private func isDeviceCompromised() -> Bool {
        #if targetEnvironment(simulator)
        return false
        #else
        return hasJailbreakArtifacts()
            || canOpenJailbreakAppScheme()
            || canWriteToRestrictedPath()
            || hasInjectedJailbreakLibrary()
        #endif
    }

    private func hasJailbreakArtifacts() -> Bool {
        let suspiciousPaths = [
            "/Applications/Cydia.app",
            "/Applications/Sileo.app",
            "/Applications/Zebra.app",
            "/Applications/Installer.app",
            "/Library/MobileSubstrate/MobileSubstrate.dylib",
            "/Library/MobileSubstrate/DynamicLibraries",
            "/Library/PreferenceBundles",
            "/Library/PreferenceLoader",
            "/bin/bash",
            "/usr/sbin/sshd",
            "/usr/bin/ssh",
            "/usr/libexec/ssh-keysign",
            "/etc/apt",
            "/private/etc/apt",
            "/var/lib/apt",
            "/private/var/lib/apt",
            "/var/cache/apt",
            "/private/var/stash",
            "/private/var/tmp/cydia.log",
            "/var/jb",
            "/private/var/jb",
            "/usr/lib/libjailbreak.dylib",
            "/usr/libexec/cydia",
            "/usr/sbin/frida-server",
            "/usr/bin/frida-server",
            "/var/jb/usr/sbin/frida-server"
        ]

        return suspiciousPaths.contains(where: { FileManager.default.fileExists(atPath: $0) })
    }

    private func canOpenJailbreakAppScheme() -> Bool {
        let suspiciousSchemes = [
            "cydia://",
            "sileo://",
            "zbra://",
            "filza://",
            "undecimus://"
        ]

        return suspiciousSchemes.compactMap(URL.init(string:)).contains {
            UIApplication.shared.canOpenURL($0)
        }
    }

    private func canWriteToRestrictedPath() -> Bool {
        let restrictedPaths = [
            "/private/" + UUID().uuidString,
            "/var/mobile/" + UUID().uuidString
        ]

        for path in restrictedPaths {
            do {
                try "test".write(toFile: path, atomically: true, encoding: .utf8)
                try? FileManager.default.removeItem(atPath: path)
                return true
            } catch {
                continue
            }
        }

        return false
    }

    private func hasInjectedJailbreakLibrary() -> Bool {
        if getenv("DYLD_INSERT_LIBRARIES") != nil {
            return true
        }

        let suspiciousLibraries = [
            "frida",
            "libcycript",
            "libhooker",
            "mobilesubstrate",
            "substitute",
            "substrate"
        ]

        for index in 0..<_dyld_image_count() {
            guard let imageName = _dyld_get_image_name(index) else {
                continue
            }

            let lowercasedImageName = String(cString: imageName).lowercased()
            if suspiciousLibraries.contains(where: { lowercasedImageName.contains($0) }) {
                return true
            }
        }

        return false
    }
}

@objc class SceneDelegate: FlutterSceneDelegate {
    override func scene(
        _ scene: UIScene,
        willConnectTo session: UISceneSession,
        options connectionOptions: UIScene.ConnectionOptions
    ) {
        super.scene(scene, willConnectTo: session, options: connectionOptions)
        guard let appDelegate = UIApplication.shared.delegate as? AppDelegate,
              let controller = window?.rootViewController as? FlutterViewController else {
            return
        }
        appDelegate.window = window
        appDelegate.configurePlatformChannels(for: controller)
    }

    override func sceneWillResignActive(_ scene: UIScene) {
        (UIApplication.shared.delegate as? AppDelegate)?
            .applicationWillResignActive(UIApplication.shared)
    }

    override func sceneDidBecomeActive(_ scene: UIScene) {
        (UIApplication.shared.delegate as? AppDelegate)?
            .applicationDidBecomeActive(UIApplication.shared)
    }

    override func sceneDidDisconnect(_ scene: UIScene) {
        (UIApplication.shared.delegate as? AppDelegate)?.endBackgroundUpdateTask()
    }
}
