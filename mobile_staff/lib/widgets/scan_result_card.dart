import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../models/checkin_result.dart';

class ScanResultCard extends StatelessWidget {
  final CheckinResult result;

  const ScanResultCard({super.key, required this.result});

  @override
  Widget build(BuildContext context) {
    final bool isSuccess = result.isValid;
    final Color mainColor = isSuccess ? Colors.green : const Color(0xFFFF5E5E);
    final IconData mainIcon = isSuccess ? Icons.check_circle_rounded : Icons.cancel_rounded;

    return Column(
      children: [
        // Status Header
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: mainColor.withValues(alpha: 0.1),
            shape: BoxShape.circle,
          ),
          child: Icon(mainIcon, size: 80, color: mainColor),
        ),
        const SizedBox(height: 24),
        Text(
          isSuccess ? 'CHECK-IN BERHASIL' : result.message.toUpperCase(),
          textAlign: TextAlign.center,
          style: TextStyle(
            fontSize: 22,
            fontWeight: FontWeight.bold,
            color: mainColor,
            letterSpacing: 0.5,
          ),
        ),
        
        if (result.eventName != null) ...[
          const SizedBox(height: 32),
          Container(
            padding: const EdgeInsets.all(24),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(24),
              border: Border.all(
                color: mainColor.withValues(alpha: 0.2),
                width: 1.5,
              ),
              boxShadow: [
                BoxShadow(
                  color: mainColor.withValues(alpha: 0.05),
                  blurRadius: 20,
                  offset: const Offset(0, 10),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _buildInfoRow('Nama', result.buyerName ?? '-'),
                Divider(height: 32, color: Colors.grey.shade100),
                _buildInfoRow('Event', result.eventName ?? '-'),
                const SizedBox(height: 16),
                _buildInfoRow('Kategori', result.tierName ?? '-'),
                Divider(height: 32, color: Colors.grey.shade100),
                _buildInfoRow('QR Code', result.qrCodeHash ?? '-'),
                
                // Show existing check-in info if already used
                if (result.isAlreadyUsed && result.checkedInAt != null) ...[
                  const SizedBox(height: 24),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFF5E5E).withValues(alpha: 0.08),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: const Color(0xFFFF5E5E).withValues(alpha: 0.2)),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Row(
                          children: [
                            Icon(Icons.warning_rounded, color: Color(0xFFFF5E5E), size: 16),
                            SizedBox(width: 8),
                            Text(
                              'Telah digunakan pada:',
                              style: TextStyle(color: Color(0xFFFF5E5E), fontSize: 13, fontWeight: FontWeight.bold),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          _formatDate(result.checkedInAt!),
                          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: Color(0xFF1E293B)),
                        ),
                        if (result.checkedInBy != null) ...[
                          const SizedBox(height: 4),
                          Text(
                            'Oleh: ${result.checkedInBy} (${result.checkedInGate ?? "-"})',
                            style: TextStyle(color: Colors.grey.shade700, fontSize: 13),
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ],
    );
  }

  Widget _buildInfoRow(String label, String value) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(
          width: 90,
          child: Text(
            label,
            style: const TextStyle(
              color: Color(0xFF94A3B8),
              fontSize: 14,
              fontWeight: FontWeight.w500,
            ),
          ),
        ),
        Expanded(
          child: Text(
            value,
            style: const TextStyle(
              fontWeight: FontWeight.bold,
              fontSize: 15,
              color: Color(0xFF1E293B),
            ),
            textAlign: TextAlign.right,
          ),
        ),
      ],
    );
  }

  String _formatDate(String dateStr) {
    try {
      final date = DateTime.parse(dateStr).toLocal();
      return DateFormat('dd MMM yyyy, HH:mm:ss').format(date);
    } catch (_) {
      return dateStr;
    }
  }
}
