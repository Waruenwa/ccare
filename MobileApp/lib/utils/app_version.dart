class AppVersion {
  const AppVersion._();

  static bool isUpdateRequired({
    required String currentVersion,
    required int currentBuild,
    required String requiredVersion,
    required int requiredBuild,
  }) {
    if (requiredVersion.trim().isEmpty) {
      return requiredBuild > 0 && currentBuild < requiredBuild;
    }

    final versionComparison = compare(currentVersion, requiredVersion);
    if (versionComparison < 0) {
      return true;
    }

    if (versionComparison > 0 || requiredBuild <= 0) {
      return false;
    }

    return currentBuild < requiredBuild;
  }

  static int compare(String currentVersion, String requiredVersion) {
    final currentParts = _parse(currentVersion);
    final requiredParts = _parse(requiredVersion);
    final maxLength = currentParts.length > requiredParts.length
        ? currentParts.length
        : requiredParts.length;

    for (var index = 0; index < maxLength; index++) {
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

  static List<int> _parse(String version) {
    return version.split('.').map((part) => int.tryParse(part) ?? 0).toList();
  }
}
