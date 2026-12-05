package com.starxflow.mobile.ui.components

import androidx.compose.foundation.Image
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import org.jetbrains.compose.resources.painterResource
import starx_flow_mobile.composeapp.generated.resources.Res
import starx_flow_mobile.composeapp.generated.resources.starx_sign_in_emblem

@Composable
fun StarXMark(modifier: Modifier = Modifier) {
    Image(
        painter = painterResource(Res.drawable.starx_sign_in_emblem),
        contentDescription = null,
        modifier = modifier
    )
}
