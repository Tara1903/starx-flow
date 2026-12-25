package com.starxflow.tv

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.starxflow.designsystem.tokens.StarXDarkColors

class TvMainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            StarXTvDashboardScreen()
        }
    }
}

/**
 * 10-foot read-only Android TV display dashboard shell (D-706).
 * Uses short-TTL device-code pairing (tv_display_readonly scope, zero stored PII pre-pair).
 */
@Composable
fun StarXTvDashboardScreen() {
    var pairingHint by remember { mutableStateOf("Scan QR or enter code in StarX Flow → Settings → Devices") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(StarXDarkColors.canvas)
            .padding(horizontal = 48.dp, vertical = 36.dp),
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text(
                    text = "StarX Flow Live Display",
                    color = StarXDarkColors.textPrimary,
                    fontSize = 32.sp,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = "Read-only TV mode • 10-foot D-pad interface",
                    color = StarXDarkColors.textSecondary,
                    fontSize = 16.sp
                )
            }
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(16.dp))
                    .background(StarXDarkColors.elevatedSurface)
                    .border(1.dp, StarXDarkColors.hairline, RoundedCornerShape(16.dp))
                    .padding(horizontal = 20.dp, vertical = 12.dp)
            ) {
                Text(
                    text = "Awaiting pairing",
                    color = StarXDarkColors.accentOnSurface,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Medium
                )
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(24.dp)
        ) {
            listOf("Active Conversations", "Upcoming Bookings", "AI Workforce Active").forEach { label ->
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(20.dp))
                        .background(StarXDarkColors.contentSurface)
                        .border(1.dp, StarXDarkColors.hairline, RoundedCornerShape(20.dp))
                        .focusable()
                        .padding(24.dp)
                ) {
                    Text(label, color = StarXDarkColors.textSecondary, fontSize = 16.sp)
                    Spacer(Modifier.height(10.dp))
                    Text("—", color = StarXDarkColors.textPrimary, fontSize = 40.sp, fontWeight = FontWeight.Bold)
                    Text("Pair workspace to stream live metrics", color = StarXDarkColors.textMuted, fontSize = 13.sp)
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(pairingHint, color = StarXDarkColors.textSecondary, fontSize = 15.sp)
            Button(
                onClick = { pairingHint = "Requesting fresh 5-minute single-use code via /api/mobile/v1/pairing…" },
                colors = ButtonDefaults.buttonColors(containerColor = StarXDarkColors.accent)
            ) {
                Text("Generate Pairing Code", color = StarXDarkColors.onAccent, fontSize = 16.sp)
            }
        }
    }
}
