import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../providers/stats_provider.dart';
import '../widgets/stat_card.dart';

class StatsScreen extends StatefulWidget {
  const StatsScreen({super.key});

  @override
  State<StatsScreen> createState() => _StatsScreenState();
}

class _StatsScreenState extends State<StatsScreen> {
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
      appBar: AppBar(
        title: const Text(
          'Statistik Event',
          style: TextStyle(fontWeight: FontWeight.bold, color: Color(0xFF1E293B)),
        ),
        backgroundColor: Colors.transparent,
        elevation: 0,
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh_rounded, color: Color(0xFF64ADC4)),
            onPressed: () => context.read<StatsProvider>().refreshAll(),
          ),
        ],
      ),
      body: Consumer<StatsProvider>(
        builder: (context, provider, child) {
          if (provider.isLoading && provider.stats == null) {
            return const Center(
              child: CircularProgressIndicator(color: Color(0xFF64ADC4)),
            );
          }

          final stats = provider.stats;
          if (stats == null) {
            return const Center(
              child: Text(
                'Gagal memuat statistik',
                style: TextStyle(color: Colors.grey),
              ),
            );
          }

          return RefreshIndicator(
            color: const Color(0xFF64ADC4),
            onRefresh: () => provider.refreshAll(),
            child: ListView(
              padding: const EdgeInsets.only(left: 20, right: 20, top: 20, bottom: 100),
              children: [
                if (stats.gate != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 24),
                    child: Row(
                      children: [
                        const Icon(Icons.door_sliding_rounded, color: Color(0xFF64ADC4)),
                        const SizedBox(width: 8),
                        Text(
                          'Gate: ${stats.gate}',
                          style: const TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.bold,
                            color: Color(0xFF64ADC4),
                          ),
                        ),
                      ],
                    ),
                  ),
                
                // Progress Bar
                Container(
                  padding: const EdgeInsets.all(24),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(24),
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withValues(alpha: 0.03),
                        blurRadius: 15,
                        offset: const Offset(0, 5),
                      ),
                    ],
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text(
                            'Progress Check-in',
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              fontSize: 16,
                              color: Color(0xFF1E293B),
                            ),
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                            decoration: BoxDecoration(
                              color: const Color(0xFF64ADC4).withValues(alpha: 0.1),
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Text(
                              '${stats.checkedInPercentage.toStringAsFixed(1)}%',
                              style: const TextStyle(
                                color: Color(0xFF64ADC4),
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 20),
                      ClipRRect(
                        borderRadius: BorderRadius.circular(8),
                        child: LinearProgressIndicator(
                          value: stats.totalTickets > 0 
                              ? stats.checkedIn / stats.totalTickets 
                              : 0,
                          backgroundColor: Colors.grey.shade100,
                          valueColor: const AlwaysStoppedAnimation<Color>(Color(0xFF64ADC4)),
                          minHeight: 10,
                        ),
                      ),
                      const SizedBox(height: 16),
                      Text(
                        '${stats.checkedIn} dari ${stats.totalTickets} tiket masuk',
                        style: TextStyle(color: Colors.grey.shade600, fontWeight: FontWeight.w500),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 24),
                
                // Grid Stats
                GridView.count(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  crossAxisCount: 2,
                  mainAxisSpacing: 16,
                  crossAxisSpacing: 16,
                  childAspectRatio: 1.1,
                  children: [
                    StatCard(
                      title: 'Sisa Tiket',
                      value: stats.remaining.toString(),
                      icon: Icons.confirmation_number_rounded,
                      color: const Color(0xFF4A90E2),
                    ),
                    StatCard(
                      title: 'Ditolak',
                      value: stats.rejected.toString(),
                      icon: Icons.cancel_rounded,
                      color: const Color(0xFFFF5E5E),
                    ),
                    StatCard(
                      title: 'Scan Saya',
                      value: stats.myCheckins.toString(),
                      icon: Icons.person_rounded,
                      color: const Color(0xFF64ADC4),
                    ),
                  ],
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}
