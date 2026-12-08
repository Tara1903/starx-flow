package com.starxflow.mobile.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.HelpOutline
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.starxflow.mobile.PlatformBackHandler
import com.starxflow.mobile.ui.components.GlassSurface
import com.starxflow.mobile.ui.components.GlassTier
import com.starxflow.mobile.ui.components.IndustryPickerField
import com.starxflow.mobile.ui.components.StarXButton
import com.starxflow.mobile.ui.components.StarXFilterChip
import com.starxflow.mobile.ui.components.StarXMark
import com.starxflow.mobile.ui.components.StarXTextField
import com.starxflow.mobile.ui.theme.LiquidEmerald
import com.starxflow.mobile.ui.theme.LocalStarXColors
import com.starxflow.mobile.ui.theme.StarXBlack
import com.starxflow.mobile.ui.theme.StarXBorder
import com.starxflow.mobile.ui.theme.StarXBorderEmerald
import com.starxflow.mobile.ui.theme.StarXDarkSurface
import com.starxflow.mobile.ui.theme.StarXFreshGreen
import com.starxflow.mobile.ui.theme.StarXGreen
import com.starxflow.mobile.ui.theme.StarXStatusError
import com.starxflow.mobile.ui.theme.StarXTextMuted
import com.starxflow.mobile.ui.theme.StarXTextPrimary
import com.starxflow.mobile.ui.theme.StarXTextSecondary
import com.starxflow.mobile.ui.viewmodel.AuthUiState
import com.starxflow.mobile.ui.viewmodel.AuthViewModel
import com.starxflow.shared.core.Constants

@Composable
fun AuthScreen(
    viewModel: AuthViewModel,
    modifier: Modifier = Modifier
) {
    val state by viewModel.uiState.collectAsState()
    val resendSecondsLeft by viewModel.resendSecondsLeft.collectAsState()
    val palette = LocalStarXColors.current

    var isSignupMode by remember { mutableStateOf(false) }
    var showRecoveryHelp by remember { mutableStateOf(false) }
    var emailInput by remember { mutableStateOf("") }
    var ownerNameInput by remember { mutableStateOf("") }
    var businessNameInput by remember { mutableStateOf("") }
    var businessTypeInput by remember { mutableStateOf("Dental Clinic") }
    var businessIndustryId by remember { mutableStateOf<String?>("dental-clinic") }
    var otpInput by remember { mutableStateOf("") }

    PlatformBackHandler(enabled = state is AuthUiState.OtpSent || showRecoveryHelp) {
        if (showRecoveryHelp) {
            showRecoveryHelp = false
        } else if (state is AuthUiState.OtpSent) {
            otpInput = ""
            viewModel.resetState()
        }
    }

    val radialTop = if (palette.isDark) LiquidEmerald.LiquidForest else LiquidEmerald.FrostedSilver

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(
                Brush.radialGradient(
                    colors = listOf(radialTop, StarXBlack, StarXBlack),
                    radius = 1200f
                )
            )
            .imePadding()
            .navigationBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 24.dp, vertical = 28.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Box(
                modifier = Modifier
                    .size(64.dp)
                    .clip(CircleShape)
                    .background(StarXDarkSurface)
                    .border(1.dp, StarXBorderEmerald, CircleShape),
                contentAlignment = Alignment.Center
            ) {
                StarXMark(Modifier.size(48.dp))
            }

            Spacer(modifier = Modifier.height(14.dp))

            Text(
                text = "StarX Flow",
                color = StarXTextPrimary,
                fontSize = 28.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = 0.5.sp
            )

            Spacer(modifier = Modifier.height(4.dp))

            Text(
                text = "Business operating system",
                color = StarXTextSecondary,
                fontSize = 14.sp
            )

            Spacer(modifier = Modifier.height(24.dp))

            GlassSurface(
                tier = GlassTier.FOCAL,
                shape = RoundedCornerShape(20.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(22.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    when (val currentState = state) {
                        is AuthUiState.Initial, is AuthUiState.Error, is AuthUiState.Loading -> {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                StarXFilterChip(
                                    label = "Sign In",
                                    isSelected = !isSignupMode,
                                    onClick = {
                                        isSignupMode = false
                                        showRecoveryHelp = false
                                    },
                                    modifier = Modifier.weight(1f)
                                )
                                StarXFilterChip(
                                    label = "Create Account",
                                    isSelected = isSignupMode,
                                    onClick = {
                                        isSignupMode = true
                                        showRecoveryHelp = false
                                    },
                                    modifier = Modifier.weight(1f)
                                )
                            }

                            Spacer(modifier = Modifier.height(18.dp))

                            Text(
                                text = if (isSignupMode) "Launch Your Workspace" else "Sign in to Command Center",
                                color = StarXTextPrimary,
                                fontSize = 18.sp,
                                fontWeight = FontWeight.SemiBold,
                                textAlign = TextAlign.Center
                            )

                            Spacer(modifier = Modifier.height(6.dp))

                            Text(
                                text = if (isSignupMode) {
                                    "Create your StarX organization with passwordless 8-character email verification."
                                } else {
                                    "Enter your business email. We'll send a secure 8-character verification code."
                                },
                                color = StarXTextSecondary,
                                fontSize = 13.sp,
                                textAlign = TextAlign.Center,
                                lineHeight = 18.sp
                            )

                            Spacer(modifier = Modifier.height(18.dp))

                            if (isSignupMode) {
                                StarXTextField(
                                    value = ownerNameInput,
                                    onValueChange = { ownerNameInput = it },
                                    placeholder = "Your full name",
                                    label = "Owner Name",
                                    leadingIcon = Icons.Default.Person
                                )
                                Spacer(modifier = Modifier.height(12.dp))
                                StarXTextField(
                                    value = businessNameInput,
                                    onValueChange = { businessNameInput = it },
                                    placeholder = "Acme Medical Aesthetics",
                                    label = "Business / Workspace Name",
                                    leadingIcon = Icons.Default.Business
                                )
                                Spacer(modifier = Modifier.height(12.dp))
                                IndustryPickerField(
                                    selectedValue = businessTypeInput,
                                    selectedIndustryId = businessIndustryId,
                                    onSelect = { bType, indId, _ ->
                                        businessTypeInput = bType
                                        businessIndustryId = indId
                                    },
                                    label = "Industry"
                                )
                                Spacer(modifier = Modifier.height(12.dp))
                            }

                            StarXTextField(
                                value = emailInput,
                                onValueChange = { emailInput = it },
                                placeholder = "owner@business.com",
                                label = "Business Email",
                                leadingIcon = Icons.Default.Email,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email)
                            )

                            if (currentState is AuthUiState.Error) {
                                Spacer(modifier = Modifier.height(12.dp))
                                Text(
                                    text = currentState.message,
                                    color = StarXStatusError,
                                    fontSize = 12.sp,
                                    textAlign = TextAlign.Center
                                )
                            }

                            Spacer(modifier = Modifier.height(20.dp))

                            StarXButton(
                                text = if (isSignupMode) "Create Workspace & Send Code" else "Send Verification Code",
                                onClick = {
                                    viewModel.sendOtp(
                                        email = emailInput,
                                        isSignup = isSignupMode,
                                        ownerName = ownerNameInput,
                                        businessName = businessNameInput,
                                        businessType = businessTypeInput
                                    )
                                },
                                isLoading = currentState is AuthUiState.Loading,
                                modifier = Modifier.fillMaxWidth()
                            )

                            Spacer(modifier = Modifier.height(14.dp))

                            Row(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(10.dp))
                                    .clickable { showRecoveryHelp = !showRecoveryHelp }
                                    .padding(horizontal = 8.dp, vertical = 4.dp)
                                    .semantics { contentDescription = "Account access and recovery help" },
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = Icons.Default.HelpOutline,
                                    contentDescription = null,
                                    tint = StarXGreen,
                                    modifier = Modifier.size(15.dp)
                                )
                                Spacer(modifier = Modifier.size(6.dp))
                                Text(
                                    text = "Need help accessing your account?",
                                    color = StarXGreen,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Medium
                                )
                            }

                            if (showRecoveryHelp) {
                                Spacer(modifier = Modifier.height(10.dp))
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(StarXDarkSurface)
                                        .border(1.dp, StarXBorder, RoundedCornerShape(12.dp))
                                        .padding(12.dp)
                                ) {
                                    Text(
                                        text = "StarX Flow uses passwordless verification — no password reset is needed. " +
                                            "Enter your registered email to receive a new 8-character login code. " +
                                            "If your inbox is unreachable or you changed staff email, contact ${Constants.SUPPORT_EMAIL} with your workspace name.",
                                        color = StarXTextSecondary,
                                        fontSize = 11.sp,
                                        lineHeight = 16.sp
                                    )
                                }
                            }
                        }

                        is AuthUiState.OtpSent -> {
                            Text(
                                text = "Enter Verification Code",
                                color = StarXTextPrimary,
                                fontSize = 18.sp,
                                fontWeight = FontWeight.SemiBold
                            )

                            Spacer(modifier = Modifier.height(6.dp))

                            Text(
                                text = "We sent an 8-character code to ${currentState.email}. Check spam or promotions if delayed.",
                                color = StarXTextSecondary,
                                fontSize = 13.sp,
                                textAlign = TextAlign.Center
                            )

                            Spacer(modifier = Modifier.height(20.dp))

                            StarXTextField(
                                value = otpInput,
                                onValueChange = { raw ->
                                    val filtered = raw.filter { it.isLetterOrDigit() }.uppercase().take(8)
                                    otpInput = filtered
                                    if (filtered.length == 8) {
                                        viewModel.verifyOtp(currentState.email, filtered)
                                    }
                                },
                                placeholder = "A7K9M2P4",
                                label = "8-Character Code",
                                leadingIcon = Icons.Default.Lock,
                                keyboardOptions = KeyboardOptions(
                                    capitalization = KeyboardCapitalization.Characters,
                                    keyboardType = KeyboardType.Ascii
                                )
                            )

                            if (currentState.error != null) {
                                Spacer(modifier = Modifier.height(12.dp))
                                Text(
                                    text = currentState.error,
                                    color = StarXStatusError,
                                    fontSize = 12.sp,
                                    textAlign = TextAlign.Center
                                )
                            }

                            Spacer(modifier = Modifier.height(20.dp))

                            StarXButton(
                                text = if (currentState.purpose == "signup") "Verify & Launch Workspace" else "Verify & Access Workspace",
                                onClick = { viewModel.verifyOtp(currentState.email, otpInput) },
                                isLoading = currentState.isVerifying,
                                modifier = Modifier.fillMaxWidth()
                            )

                            Spacer(modifier = Modifier.height(10.dp))

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                StarXButton(
                                    text = if (resendSecondsLeft > 0) "Resend (${resendSecondsLeft}s)" else "Resend Code",
                                    onClick = { viewModel.resendOtp() },
                                    enabled = resendSecondsLeft == 0 && !currentState.isVerifying,
                                    isSecondary = true,
                                    modifier = Modifier.weight(1f)
                                )
                                StarXButton(
                                    text = "Change Email",
                                    onClick = {
                                        otpInput = ""
                                        viewModel.resetState()
                                    },
                                    isSecondary = true,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }

                        is AuthUiState.Authenticated -> {
                            Text(
                                text = "Authenticated!",
                                color = StarXGreen,
                                fontSize = 18.sp,
                                fontWeight = FontWeight.Bold
                            )
                            Spacer(modifier = Modifier.height(8.dp))
                            Text(
                                text = "Welcome back, ${currentState.user.name}",
                                color = StarXTextSecondary,
                                fontSize = 14.sp
                            )
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(20.dp))

            Text(
                text = "Protected by StarX Enterprise Shield & Supabase RLS",
                color = StarXTextMuted,
                fontSize = 11.sp,
                textAlign = TextAlign.Center
            )
        }
    }
}
