import 'package:flutter/material.dart';

class ChatServiceMenu extends StatelessWidget {
  const ChatServiceMenu(
      {super.key,
      required this.expanded,
      required this.onToggle,
      required this.onSelect,
      this.enabled = true,
      this.customerName = ''});
  final bool expanded;
  final VoidCallback onToggle;
  final ValueChanged<String> onSelect;
  final bool enabled;
  final String customerName;

  @override
  Widget build(BuildContext context) {
    const green = Color(0xFF103533);
    return Container(
      margin: const EdgeInsets.fromLTRB(12, 4, 12, 6),
      decoration: BoxDecoration(
          color: Colors.white,
          border: Border.all(color: const Color(0xFFDDE8E4)),
          borderRadius: BorderRadius.circular(16)),
      child: Material(
          color: Colors.transparent,
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            ListTile(
              dense: true,
              leading: const CircleAvatar(
                  backgroundColor: Color(0xFFE8F3ED),
                  child: Text('C',
                      style: TextStyle(
                          color: green, fontWeight: FontWeight.bold))),
              title: Text(
                  expanded
                      ? 'สวัสดีค่ะ${customerName.isEmpty ? '' : ' คุณ $customerName'}'
                      : 'เมนูบริการของน้อง C',
                  style: const TextStyle(fontWeight: FontWeight.w600)),
              subtitle: expanded
                  ? const Text('เลือกหัวข้อ หรือพิมพ์คำถามได้เลยค่ะ')
                  : null,
              trailing: Icon(expanded ? Icons.expand_less : Icons.expand_more),
              onTap: onToggle,
            ),
            if (expanded)
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                child: Column(children: [
                  for (final item in <(IconData, String)>[
                    (Icons.payments_outlined, 'ชำระเงิน'),
                    (Icons.description_outlined, 'ขอเอกสาร'),
                    (Icons.support_agent, 'ติดต่อเจ้าหน้าที่'),
                  ])
                    Padding(
                      padding: const EdgeInsets.only(top: 5),
                      child: SizedBox(
                          width: double.infinity,
                          child: OutlinedButton.icon(
                            onPressed: enabled ? () => onSelect(item.$2) : null,
                            icon: Icon(item.$1, size: 20),
                            label: Align(
                                alignment: Alignment.centerLeft,
                                child: Text(item.$2)),
                            style: OutlinedButton.styleFrom(
                                foregroundColor: green,
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 14, vertical: 10),
                                shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(10))),
                          )),
                    ),
                ]),
              ),
          ])),
    );
  }
}

class ChatWelcomeCard extends StatelessWidget {
  const ChatWelcomeCard(
      {super.key,
      required this.onSelect,
      this.customerName = '',
      this.enabled = true});
  final ValueChanged<String> onSelect;
  final String customerName;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    const green = Color(0xFF103533);
    return Container(
      margin: const EdgeInsets.all(16),
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
          color: Colors.white, borderRadius: BorderRadius.circular(20)),
      child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            const CircleAvatar(
                backgroundColor: Color(0xFFE8F3ED),
                child: Text('C',
                    style:
                        TextStyle(color: green, fontWeight: FontWeight.bold))),
            const SizedBox(height: 16),
            Text('สวัสดีค่ะ${customerName.isEmpty ? '' : ' คุณ $customerName'}',
                style: const TextStyle(
                    fontSize: 20, fontWeight: FontWeight.bold, color: green)),
            const SizedBox(height: 8),
            const Text('วันนี้ให้น้อง C ช่วยเรื่องอะไรคะ?',
                style: TextStyle(fontSize: 16)),
            const SizedBox(height: 4),
            const Text('เลือกหัวข้อด้านล่าง หรือพิมพ์คุยกันได้เลยค่ะ',
                style: TextStyle(color: Colors.black54, fontSize: 13)),
            const SizedBox(height: 16),
            for (final topic in [
              'สอบถามยอดชำระ',
              'วิธีชำระเงิน / ขอ QR',
              'ขอเอกสาร',
              'ติดต่อเจ้าหน้าที่'
            ])
              Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: SizedBox(
                      width: double.infinity,
                      child: OutlinedButton(
                          onPressed: enabled ? () => onSelect(topic) : null,
                          style: OutlinedButton.styleFrom(
                              foregroundColor: green,
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 14, vertical: 14),
                              side: const BorderSide(color: Color(0xFFDDE8E4)),
                              shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(12))),
                          child: Row(children: [
                            Expanded(child: Text(topic)),
                            const Icon(Icons.chevron_right, size: 20)
                          ])))),
          ]),
    );
  }
}

class ChatQuickActions extends StatelessWidget {
  const ChatQuickActions(
      {super.key, required this.onSelect, this.enabled = true});
  final ValueChanged<String> onSelect;
  final bool enabled;

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
        child: Row(children: [
          for (final topic in ['ชำระเงิน', 'ขอเอกสาร', 'ติดต่อเจ้าหน้าที่'])
            Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ActionChip(
                    backgroundColor: Colors.white,
                    avatar: Icon(
                        topic == 'ติดต่อเจ้าหน้าที่'
                            ? Icons.support_agent
                            : topic == 'ชำระเงิน'
                                ? Icons.payments_outlined
                                : Icons.description_outlined,
                        size: 18),
                    label: Text(topic),
                    onPressed: enabled ? () => onSelect(topic) : null))
        ]),
      );
}

class ChatHandoffStatus extends StatelessWidget {
  const ChatHandoffStatus(
      {super.key, required this.waitingForDetails, this.assignedName});
  final bool waitingForDetails;
  final String? assignedName;

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        margin: const EdgeInsets.fromLTRB(12, 4, 12, 8),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
            color: const Color(0xFFE8F3ED),
            borderRadius: BorderRadius.circular(14)),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(
              waitingForDetails
                  ? Icons.edit_note
                  : assignedName == null
                      ? Icons.hourglass_top
                      : Icons.support_agent,
              color: const Color(0xFF103533)),
          const SizedBox(width: 10),
          Expanded(
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                Text(
                    waitingForDetails
                        ? 'ระบุเรื่องก่อนเข้าคิว'
                        : assignedName == null
                            ? 'กำลังรอเจ้าหน้าที่รับเรื่อง'
                            : 'คุณ$assignedName พร้อมให้บริการ',
                    style: const TextStyle(fontWeight: FontWeight.w600)),
                const SizedBox(height: 4),
                Text(
                    waitingForDetails
                        ? 'พิมพ์เรื่องที่ต้องการให้ช่วยในช่องด้านล่าง แล้วกดส่ง'
                        : assignedName == null
                            ? 'ส่งรายละเอียดหรือแนบไฟล์เพิ่มเติมได้ในห้องนี้'
                            : 'สนทนาต่อในห้องนี้ได้เลยค่ะ',
                    style:
                        const TextStyle(fontSize: 12, color: Colors.black54)),
              ])),
        ]),
      );
}
