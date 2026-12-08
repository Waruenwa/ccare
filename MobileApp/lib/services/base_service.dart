import 'package:mobile_chaseapp/services/authenticated_http_client.dart';
import 'package:mobile_chaseapp/config/app_environment.dart';

class BaseService {
  // Keep the trailing slash because service methods append paths directly.
  String get domain => AppEnvironment.apiBaseUrl;
  String get domainChat => AppEnvironment.chatBaseUrl;

  final AuthenticatedHttpClient client = AuthenticatedHttpClient();

  Uri get _apiUri => AppEnvironment.apiBaseUri;
  Uri get _chatUri => AppEnvironment.chatBaseUri;
  Uri get _publicAssetBaseUri => _apiUri.replace(path: '/');

  String get chatSocketOrigin {
    final uri = _chatUri;
    final portSegment = uri.hasPort ? ':${uri.port}' : '';
    return '${uri.scheme}://${uri.host}$portSegment';
  }

  String get chatSocketPath {
    final normalizedBasePath = _normalizeBasePath(_chatUri.path);
    if (normalizedBasePath.isEmpty) {
      return '/socket.io';
    }

    return '$normalizedBasePath/socket.io';
  }

  String resolvePublicAssetUrl(String assetName, {required String folder}) {
    if (assetName.isEmpty) {
      return assetName;
    }

    if (_isAbsoluteUrl(assetName)) {
      return assetName;
    }

    final normalizedFolder = folder.trim().replaceAll(RegExp(r'^/+|/+$'), '');
    final normalizedAssetName = assetName.trim().replaceAll(RegExp(r'^/+'), '');
    return _publicAssetBaseUri
        .resolve('public/$normalizedFolder/$normalizedAssetName')
        .toString();
  }

  String get chatUploadBaseUrl => _chatUri.resolve('upload/img/').toString();

  String resolveChatImageUrl(String imageUrl) {
    if (imageUrl.isEmpty) {
      return imageUrl;
    }

    if (!_isAbsoluteUrl(imageUrl)) {
      return _chatUri.resolve('upload/img/$imageUrl').toString();
    }

    final parsedImageUri = Uri.tryParse(imageUrl);
    if (parsedImageUri == null) {
      return imageUrl;
    }

    final shouldRewriteLegacyChatUrl =
        (parsedImageUri.host == 'www.cfasia.co.th' ||
                parsedImageUri.host == 'cfasia.co.th') &&
            (parsedImageUri.path.contains('/chat/upload/img/') ||
                parsedImageUri.path.contains('/chat-mobile/upload/img/'));
    final shouldRewriteLocalChatUrl = (parsedImageUri.host == 'localhost' ||
            parsedImageUri.host == '127.0.0.1') &&
        parsedImageUri.path.startsWith('/upload/img/') &&
        parsedImageUri.host != _chatUri.host;
    if ((!shouldRewriteLegacyChatUrl && !shouldRewriteLocalChatUrl) ||
        parsedImageUri.pathSegments.isEmpty) {
      return imageUrl;
    }

    return _chatUri
        .resolve('upload/img/${parsedImageUri.pathSegments.last}')
        .toString();
  }

  String _normalizeBasePath(String path) {
    final trimmedPath = path.trim();
    if (trimmedPath.isEmpty || trimmedPath == '/') {
      return '';
    }

    return trimmedPath.endsWith('/')
        ? trimmedPath.substring(0, trimmedPath.length - 1)
        : trimmedPath;
  }

  bool _isAbsoluteUrl(String value) =>
      value.startsWith('http://') || value.startsWith('https://');
}
