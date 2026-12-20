import 'package:flutter/material.dart';

class AppColors {
  static const Color tealPrimary = Color(0xFF5EADB6);
  static const Color tealMid = Color(0xFF4A9AA3);
  static const Color tealDeep = Color(0xFF3D8A93);
  static const Color tealMist = Color(0xFFDCEEF1);
  static const Color neutralMist = Color(0xFFEEF4F6);
  static const Color peachMist = Color(0xFFF6EBDF);
  static const Color peachGlow = Color(0xFFF2BD86);
  static const Color textDark = Color(0xFF162430);
  static const Color textMuted = Color(0xFF526575);

  static const LinearGradient primaryGradient = LinearGradient(
    colors: [tealPrimary, tealMid, tealDeep],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient canvasGradient = LinearGradient(
    colors: [tealMist, neutralMist, peachMist],
    stops: [0.0, 0.46, 1.0],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );
}

class TealPeachBackdrop extends StatelessWidget {
  final Widget child;
  const TealPeachBackdrop({super.key, required this.child});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(gradient: AppColors.canvasGradient),
      child: Stack(
        fit: StackFit.expand,
        children: [
          // Top-left Cool Teal atmospheric orb
          Positioned(
            top: -90,
            left: -70,
            child: IgnorePointer(
              child: Container(
                width: 300,
                height: 300,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(
                    colors: [
                      AppColors.tealPrimary.withValues(alpha: 0.36),
                      Colors.transparent,
                    ],
                    stops: const [0.05, 1.0],
                  ),
                ),
              ),
            ),
          ),
          // Bottom-right Warm Peach Sunset atmospheric orb
          Positioned(
            bottom: -90,
            right: -70,
            child: IgnorePointer(
              child: Container(
                width: 320,
                height: 320,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(
                    colors: [
                      AppColors.peachGlow.withValues(alpha: 0.4),
                      Colors.transparent,
                    ],
                    stops: const [0.05, 1.0],
                  ),
                ),
              ),
            ),
          ),
          child,
        ],
      ),
    );
  }
}
