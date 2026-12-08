class DateFormatter {
  static String formatDate(String? inputDate) {
    if (inputDate == null || inputDate.isEmpty) {
      return '-';
    }

    String? year;
    String? month;
    String? day;

    if (inputDate.length >= 8 && RegExp(r'^\d{8}').hasMatch(inputDate)) {
      year = inputDate.substring(0, 4);
      month = inputDate.substring(4, 6);
      day = inputDate.substring(6, 8);
    } else {
      final parsedDate = DateTime.tryParse(inputDate);
      if (parsedDate != null) {
        year = parsedDate.year.toString();
        month = parsedDate.month.toString().padLeft(2, '0');
        day = parsedDate.day.toString().padLeft(2, '0');
      }
    }

    if (year == null || month == null || day == null) {
      return inputDate;
    }

    final monthNames = [
      '',
      'มกราคม',
      'กุมภาพันธ์',
      'มีนาคม',
      'เมษายน',
      'พฤษภาคม',
      'มิถุนายน',
      'กรกฎาคม',
      'สิงหาคม',
      'กันยายน',
      'ตุลาคม',
      'พฤศจิกายน',
      'ธันวาคม',
    ];

    final monthIndex = int.tryParse(month);
    if (monthIndex == null || monthIndex < 1 || monthIndex > 12) {
      return inputDate;
    }

    final formattedDate = '$day ${monthNames[monthIndex]} $year';

    return formattedDate;
  }
}
