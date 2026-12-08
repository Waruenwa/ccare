import 'package:mobile_chaseapp/services/base_service.dart';

class ImageNetwork {
  static String get url => BaseService().domain;

  static String publicImage(String imageName) =>
      BaseService().resolvePublicAssetUrl(imageName, folder: 'image');

  static String publicImgAll(String imageName) =>
      BaseService().resolvePublicAssetUrl(imageName, folder: 'img_all');
}
