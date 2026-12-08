import 'package:flutter/material.dart';
import 'package:get/get.dart';

class FormOtherController extends GetxController {
  // final phoneController = TextEditingController();
  final detailController = TextEditingController();

  var selectedOption = ''.obs;

  void setSelectedOption(String? value) {
    if (value != null) {
      selectedOption.value = value;
    }
  }

  @override
  void dispose() {
    // phoneController.dispose();
    detailController.dispose();
    super.dispose();
  }
}
