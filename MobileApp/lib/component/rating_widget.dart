import 'package:animations/animations.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:mobile_chaseapp/controller/updatestarpont_controller.dart';

// Read MediaQuery inside the route so keyboard and rotation changes stay live.
Future<void> showServiceRatingDialog(BuildContext context) async {
  await showModal<void>(
    context: context,
    configuration: const FadeScaleTransitionConfiguration(
      transitionDuration: Duration(milliseconds: 300),
      reverseTransitionDuration: Duration(milliseconds: 150),
      barrierDismissible: false,
    ),
    builder: (context) => MediaQuery.withClampedTextScaling(
      minScaleFactor: 1,
      maxScaleFactor: 1,
      child: const PopScope(
        canPop: false,
        child: RatingDialogWidget(),
      ),
    ),
  );
}

class RatingDialogWidget extends StatefulWidget {
  const RatingDialogWidget({super.key});

  @override
  State<RatingDialogWidget> createState() => _RatingDialogWidgetState();
}

class _RatingDialogWidgetState extends State<RatingDialogWidget> {
  // แก้ข้อความหรือเพิ่มเหตุผลในรายการนี้ได้ โดยคงตัวเลือก _otherReason ไว้
  static const String _otherReason = 'อื่นๆ';
  static const String _detailsReason = 'อยากเห็นรายละเอียดมากขึ้น (โปรดระบุ)';
  static const List<String> _feedbackReasons = [
    'ยอดหนี้ไม่ตรง หรือชำระแล้วยอดไม่ลด',
    _detailsReason,
    'แอปช้า ค้าง หรือเข้าใช้งานยาก',
    'ติดต่อเจ้าหน้าที่ยาก หรือรอคำตอบนาน',
    _otherReason,
  ];
  static final RegExp _allowedCommentCharacters =
      RegExp(r'[a-zA-Z\u0E01-\u0E3A\u0E40-\u0E4E ]');
  static final RegExp _validComment =
      RegExp(r'^[a-zA-Z\u0E01-\u0E3A\u0E40-\u0E4E ]+$');

  String? _selectedReason;
  bool _reasonsExpanded = false;
  bool get _needsReason => rating == 1 || rating == 2;
  bool get _needsComment =>
      _needsReason &&
      (_selectedReason == _otherReason || _selectedReason == _detailsReason);
  bool get _canSave =>
      rating > 0 &&
      (!_needsReason || _selectedReason != null) &&
      (!_needsComment || _validComment.hasMatch(commentcontroller.text.trim()));

  final _commentKey = GlobalKey();
  final _commentFocus = FocusNode();
  double _keyboardInset = 0;

  @override
  void initState() {
    super.initState();
    _commentFocus.addListener(_onCommentFocus);
  }

  void _onCommentFocus() {
    if (_commentFocus.hasFocus) {
      _showComment();
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final inset = MediaQuery.viewInsetsOf(context).bottom;
    if (inset != _keyboardInset) {
      _keyboardInset = inset;
      if (_commentFocus.hasFocus) {
        _showComment(animate: false);
      }
    }
  }

  void _showComment({bool animate = true}) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || !_needsComment) {
        return;
      }
      final commentContext = _commentKey.currentContext;
      if (commentContext != null) {
        Scrollable.ensureVisible(
          commentContext,
          duration: animate ? const Duration(milliseconds: 250) : Duration.zero,
          curve: Curves.easeOut,
          alignment: 0,
        );
      }
    });
  }

  final formkey = GlobalKey<FormState>();
  double rating = 0;
  String feedbackMessage = '';
  final commentcontroller = TextEditingController();
  String maidaiHai = '';
  bool checkeatting = false;

  @override
  void dispose() {
    _commentFocus.dispose();
    commentcontroller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final keyboardVisible = MediaQuery.viewInsetsOf(context).bottom > 0;
    return SafeArea(
      child: Dialog(
        insetPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        insetAnimationDuration: Duration.zero,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 440),
          child: Form(
            key: formkey,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Flexible(
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        const Text(
                          '😊  ประเมินการให้บริการ',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            color: Color(0xFF103533),
                            fontWeight: FontWeight.bold,
                            fontSize: 20,
                          ),
                        ),
                        const SizedBox(height: 8),
                        const Text(
                          'แตะเลือกความพึงพอใจของคุณ',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 18,
                            color: Color(0xFF103533),
                          ),
                        ),
                        const SizedBox(height: 8),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            _buildRatingEmoji(1, '☹️', 'ไม่พอใจ'),
                            _buildRatingEmoji(2, '😐', 'เฉย ๆ'),
                            _buildRatingEmoji(3, '😊', 'พอใจ'),
                          ],
                        ),
                        if (checkeatting) ...[
                          const SizedBox(height: 8),
                          const Text(
                            'กรุณาให้คะแนนความพึงพอใจในการใช้แอพพลิเคชั่น',
                            textAlign: TextAlign.center,
                            style: TextStyle(color: Colors.red, fontSize: 15),
                          ),
                        ],
                        if (feedbackMessage.isNotEmpty) ...[
                          const SizedBox(height: 6),
                          Text(
                            feedbackMessage,
                            textAlign: TextAlign.center,
                            style: const TextStyle(fontSize: 18),
                          ),
                        ],
                        if (!keyboardVisible) ...[
                          const SizedBox(height: 8),
                          const Text(
                            'ความคิดเห็นของท่านเป็นประโยชน์ต่อการนำไปพัฒนาและการปรับปรุงการบริการให้ดียิ่งขึ้น ขอบคุณที่ใช้บริการค่ะ 😊',
                            style: TextStyle(fontSize: 15),
                          ),
                        ],
                        if (_needsReason) ...[
                          const SizedBox(height: 8),
                          const Text('กรุณาเลือกเหตุผล',
                              style: TextStyle(fontSize: 18)),
                          const SizedBox(height: 6),
                          FormField<String>(
                            key: ValueKey(rating),
                            initialValue: _selectedReason,
                            validator: (value) {
                              if (_needsReason && value == null) {
                                return 'กรุณาเลือกเหตุผล';
                              }
                              return null;
                            },
                            builder: (field) => Column(
                              children: [
                                InkWell(
                                  onTap: () {
                                    setState(() {
                                      _reasonsExpanded = !_reasonsExpanded;
                                    });
                                  },
                                  child: InputDecorator(
                                    decoration: InputDecoration(
                                      border: const OutlineInputBorder(),
                                      errorText: field.errorText,
                                    ),
                                    child: Row(
                                      children: [
                                        Expanded(
                                          child: Text(
                                            _selectedReason ?? 'เลือกเหตุผล',
                                            style:
                                                const TextStyle(fontSize: 20),
                                          ),
                                        ),
                                        Icon(_reasonsExpanded
                                            ? Icons.expand_less
                                            : Icons.expand_more),
                                      ],
                                    ),
                                  ),
                                ),
                                if (_reasonsExpanded)
                                  Container(
                                    decoration: BoxDecoration(
                                      border: Border.all(
                                        color: Colors.grey.shade400,
                                      ),
                                      borderRadius: BorderRadius.circular(4),
                                    ),
                                    child: Column(
                                      children: _feedbackReasons.map((reason) {
                                        final selected =
                                            _selectedReason == reason;
                                        return Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.stretch,
                                          children: [
                                            ListTile(
                                              leading: Icon(
                                                selected
                                                    ? Icons.radio_button_checked
                                                    : Icons
                                                        .radio_button_unchecked,
                                                color: const Color(0xFF103533),
                                              ),
                                              title: Text(reason,
                                                  style: const TextStyle(
                                                      fontSize: 20)),
                                              selected: selected,
                                              selectedColor:
                                                  const Color(0xFF103533),
                                              onTap: () {
                                                field.didChange(reason);
                                                setState(() {
                                                  if (_selectedReason !=
                                                      reason) {
                                                    commentcontroller.clear();
                                                  }
                                                  _selectedReason = reason;
                                                });
                                                if (_needsComment) {
                                                  _showComment();
                                                }
                                              },
                                            ),
                                            if (selected && _needsComment)
                                              Padding(
                                                padding:
                                                    const EdgeInsets.fromLTRB(
                                                        12, 0, 12, 12),
                                                child: _buildComment(
                                                    keyboardVisible),
                                              ),
                                          ],
                                        );
                                      }).toList(),
                                    ),
                                  ),
                                if (!_reasonsExpanded && _needsComment)
                                  Padding(
                                    padding: const EdgeInsets.only(top: 12),
                                    child: _buildComment(keyboardVisible),
                                  ),
                              ],
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
                const Divider(height: 1),
                Padding(
                  padding: EdgeInsets.all(keyboardVisible ? 8 : 16),
                  child: ElevatedButton(
                    onPressed: _canSave ? _saveRating : null,
                    style: ElevatedButton.styleFrom(
                      minimumSize: const Size.fromHeight(48),
                      padding: const EdgeInsets.symmetric(
                          horizontal: 16, vertical: 12),
                      backgroundColor: const Color(0xFF103533),
                      foregroundColor: Colors.white,
                      disabledBackgroundColor: const Color(0xFFE0E0E0),
                      disabledForegroundColor: const Color(0xFF616161),
                      shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(8)),
                    ),
                    child: const Text('บันทึกคะแนน',
                        style: TextStyle(fontSize: 18)),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildRatingEmoji(int value, String emoji, String label) {
    final selected = rating == value;
    return Expanded(
        child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 4),
      child: Semantics(
        button: true,
        selected: selected,
        label: '$value คะแนน $label',
        child: InkWell(
          key: ValueKey('rating-$value'),
          borderRadius: BorderRadius.circular(16),
          onTap: () {
            setState(() {
              checkeatting = false;
              if (rating != value) {
                _selectedReason = null;
                _reasonsExpanded = false;
                formkey.currentState?.reset();
                commentcontroller.clear();
              }
              rating = value.toDouble();
              updateFeedbackMessage();
            });
          },
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 150),
            padding: const EdgeInsets.symmetric(vertical: 8),
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: selected ? const Color(0xFFE0EFEC) : Colors.transparent,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(
                color: selected ? const Color(0xFF103533) : Colors.transparent,
                width: 2,
              ),
            ),
            child: ExcludeSemantics(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(emoji, style: const TextStyle(fontSize: 40)),
                  const SizedBox(height: 4),
                  Text(label,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 16,
                        color: const Color(0xFF103533),
                        fontWeight:
                            selected ? FontWeight.bold : FontWeight.normal,
                      )),
                ],
              ),
            ),
          ),
        ),
      ),
    ));
  }

  Widget _buildComment(bool keyboardVisible) {
    return TextFormField(
      key: _commentKey,
      focusNode: _commentFocus,
      minLines: keyboardVisible ? 1 : 2,
      maxLines: keyboardVisible ? 2 : 3,
      controller: commentcontroller,
      onChanged: (_) => setState(() {}),
      inputFormatters: [
        FilteringTextInputFormatter.allow(
          _allowedCommentCharacters,
        ),
      ],
      validator: (value) {
        final comment = value?.trim() ?? '';
        if (comment.isEmpty) {
          return 'กรุณาระบุความคิดเห็น';
        }
        if (!_validComment.hasMatch(comment)) {
          return 'กรอกได้เฉพาะตัวอักษรไทย อังกฤษ และช่องว่าง';
        }
        return null;
      },
      decoration: const InputDecoration(
        labelText: 'กรุณาระบุความคิดเห็น',
        helperText: 'เฉพาะตัวอักษรไทย อังกฤษ และช่องว่าง',
        helperMaxLines: 2,
        labelStyle: TextStyle(color: Color(0xFF103533)),
        floatingLabelStyle: TextStyle(color: Color(0xFF103533)),
        border: OutlineInputBorder(),
        enabledBorder: OutlineInputBorder(
          borderSide: BorderSide(color: Color(0xFF103533)),
        ),
        focusedBorder: OutlineInputBorder(
          borderSide: BorderSide(color: Color(0xFF103533), width: 2),
        ),
      ),
      cursorColor: const Color(0xFF103533),
      textInputAction: TextInputAction.done,
      onFieldSubmitted: (_) => _commentFocus.unfocus(),
      onTapOutside: (_) => _commentFocus.unfocus(),
    );
  }

  Future<void> _saveRating() async {
    if (rating == 0) {
      setState(() => checkeatting = true);
      return;
    }
    if (!formkey.currentState!.validate()) {
      return;
    }
    setState(() => checkeatting = false);
    maidaiHai = '';
    await UpdateStarController().fetchUpdateStar(
      'N',
      _needsReason
          ? (_needsComment
              ? (_selectedReason == _detailsReason
                  ? '$_selectedReason: ${commentcontroller.text.trim()}'
                  : commentcontroller.text.trim())
              : _selectedReason!)
          : '',
      rating.toString(),
      maidaiHai,
    );
    if (!mounted) {
      return;
    }
    Navigator.of(context).pop();
  }

  void updateFeedbackMessage() {
    if (rating == 3) {
      feedbackMessage = 'พึงพอใจมาก';
    } else if (rating == 2) {
      feedbackMessage = 'พึงพอใจปานกลาง';
    } else if (rating == 1) {
      feedbackMessage = 'ไม่พึงพอใจ';
    }
  }
}
