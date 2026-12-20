import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:intl/intl.dart';
import '../providers/stats_provider.dart';

class HistoryScreen extends StatefulWidget {
  const HistoryScreen({super.key});

  @override
  State<HistoryScreen> createState() => _HistoryScreenState();
}

class _HistoryScreenState extends State<HistoryScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<StatsProvider>().refreshAll();
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: AppBar(
        title: const Text(
          'Riwayat Scan',
          style: TextStyle(fontWeight: FontWeight.bold, color: Color(0xFF1E293B)),
        ),
        backgroundColor: Colors.transparent,
        elevation: 0,
        actions: [
          IconButton(
            tooltip: 'Muat ulang riwayat',
            icon: const Icon(Icons.refresh_rounded, color: Color(0xFF3D8A93)),
            onPressed: () => context.read<StatsProvider>().refreshAll(),
          ),
        ],
      ),
      body: Consumer<StatsProvider>(
        builder: (context, provider, child) {
          if (provider.isLoading && provider.history.isEmpty) {
            return const Center(
              child: CircularProgressIndicator(color: Color(0xFF3D8A93)),
            );
          }

          if (provider.history.isEmpty) {
            return RefreshIndicator(
              color: const Color(0xFF3D8A93),
              onRefresh: () => provider.refreshAll(),
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                children: const [
                  SizedBox(height: 180),
                  Icon(Icons.history_rounded, size: 64, color: Colors.black12),
                  SizedBox(height: 16),
                  Center(
                    child: Text(
                      'Belum ada riwayat scan',
                      style: TextStyle(color: Colors.grey, fontSize: 16),
                    ),
                  ),
                ],
              ),
            );
          }

          return RefreshIndicator(
            color: const Color(0xFF3D8A93),
            onRefresh: () => provider.refreshAll(),
            child: ListView.builder(
              padding: const EdgeInsets.only(left: 16, right: 16, top: 16, bottom: 100),
              itemCount: provider.history.length,
              itemBuilder: (context, index) {
                final item = provider.history[index];
                final date = DateTime.tryParse(item.timestamp);
                final formattedDate = date != null
                    ? DateFormat('dd MMM yyyy, HH:mm').format(date.toLocal())
                    : item.timestamp;

                final bool isValid = item.ticketStatus == 'USED';
                
                return Container(
                  margin: const EdgeInsets.only(bottom: 12),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(20),
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withValues(alpha: 0.03),
                        blurRadius: 10,
                        offset: const Offset(0, 4),
                      ),
                    ],
                  ),
                  child: ListTile(
                    contentPadding: const EdgeInsets.all(16),
                    leading: Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: isValid ? Colors.green.shade50 : Colors.red.shade50,
                        shape: BoxShape.circle,
                      ),
                      child: Icon(
                        isValid ? Icons.check_circle_rounded : Icons.cancel_rounded,
                        color: isValid ? Colors.green : Colors.red,
                        size: 28,
                      ),
                    ),
                    title: Text(
                      item.buyerName.isNotEmpty ? item.buyerName : 'Unknown',
                      style: const TextStyle(
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF1E293B),
                        fontSize: 16,
                      ),
                    ),
                    subtitle: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const SizedBox(height: 6),
                        Text(
                          '${item.eventName} - ${item.tierName}',
                          style: const TextStyle(color: Color(0xFF475569)),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'QR: ${item.qrCodeHash}',
                          style: TextStyle(
                            fontFamily: 'monospace',
                            color: Colors.grey.shade500,
                            fontSize: 12,
                          ),
                        ),
                        if (item.gateName != null)
                          Padding(
                            padding: const EdgeInsets.only(top: 4),
                            child: Text('Gate: ${item.gateName}', style: const TextStyle(color: Color(0xFF3D8A93), fontWeight: FontWeight.w600, fontSize: 12)),
                          ),
                        const SizedBox(height: 4),
                        Text(formattedDate, style: TextStyle(color: Colors.grey.shade400, fontSize: 12)),
                      ],
                    ),
                    isThreeLine: true,
                  ),
                );
              },
            ),
          );
        },
      ),
    );
  }
}
