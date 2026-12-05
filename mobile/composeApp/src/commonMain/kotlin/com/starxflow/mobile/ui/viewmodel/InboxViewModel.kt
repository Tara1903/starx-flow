package com.starxflow.mobile.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import com.starxflow.shared.core.StarXResult
import com.starxflow.shared.domain.model.Conversation
import com.starxflow.shared.domain.model.Message
import com.starxflow.shared.domain.repository.InboxRepository

data class InboxUiState(
    val isLoading: Boolean = false,
    val conversations: List<Conversation> = emptyList(),
    val filteredConversations: List<Conversation> = emptyList(),
    val selectedConversation: Conversation? = null,
    val messages: List<Message> = emptyList(),
    val isMessagesLoading: Boolean = false,
    val isSending: Boolean = false,
    val replyText: String = "",
    val isUpdatingControl: Boolean = false,
    val isSuggestingDraft: Boolean = false,
    val suggestedDraft: String? = null,
    val suggestedProvider: String? = null,
    val selectedChannel: String = "All", // All, WhatsApp, Instagram, Email, Web
    val searchQuery: String = "",
    val threadReadError: String? = null,
    val error: String? = null
)

class InboxViewModel(
    private val inboxRepository: InboxRepository
) : ViewModel() {

    private val _uiState = MutableStateFlow(InboxUiState(isLoading = true))
    val uiState: StateFlow<InboxUiState> = _uiState.asStateFlow()
    private var conversationsJob: Job? = null
    private var messagesJob: Job? = null
    private var suggestionJob: Job? = null

    init {
        loadConversations()
    }

    fun loadConversations() {
        if (conversationsJob?.isActive == true) return
        conversationsJob = viewModelScope.launch {
            inboxRepository.getConversations()
                .collect { result ->
                    when (result) {
                        is StarXResult.Success -> {
                            val list = result.data
                            _uiState.value = _uiState.value.copy(
                                isLoading = false,
                                conversations = list,
                                filteredConversations = filterConversations(list, _uiState.value.selectedChannel, _uiState.value.searchQuery),
                                error = if (_uiState.value.selectedConversation == null) null else _uiState.value.error
                            )
                        }
                        is StarXResult.Error -> {
                            _uiState.value = _uiState.value.copy(
                                isLoading = false,
                                error = if (_uiState.value.selectedConversation == null) result.message else _uiState.value.error
                            )
                        }
                        StarXResult.Loading -> {
                            _uiState.value = _uiState.value.copy(isLoading = _uiState.value.conversations.isEmpty())
                        }
                    }
                }
        }
    }

    fun selectConversation(conversation: Conversation?) {
        if (conversation?.id == _uiState.value.selectedConversation?.id) return
        messagesJob?.cancel()
        suggestionJob?.cancel()
        _uiState.value = _uiState.value.copy(
            selectedConversation = conversation,
            messages = emptyList(),
            isMessagesLoading = conversation != null,
            replyText = "",
            isSuggestingDraft = false,
            suggestedDraft = null,
            suggestedProvider = null,
            threadReadError = null,
            error = null
        )
        if (conversation != null) {
            loadMessages(conversation.id)
        }
    }

    private fun loadMessages(conversationId: String) {
        messagesJob?.cancel()
        messagesJob = viewModelScope.launch {
            inboxRepository.getMessages(conversationId).collect { result ->
                if (_uiState.value.selectedConversation?.id != conversationId) return@collect
                when (result) {
                    is StarXResult.Success -> {
                        _uiState.value = _uiState.value.copy(
                            isMessagesLoading = false,
                            threadReadError = null,
                            messages = result.data
                        )
                    }
                    is StarXResult.Error -> {
                        _uiState.value = _uiState.value.copy(
                            isMessagesLoading = false,
                            threadReadError = result.message
                        )
                    }
                    StarXResult.Loading -> Unit
                }
            }
        }
    }

    fun refreshVisibleInbox() {
        val conversation = _uiState.value.selectedConversation
        if (conversation == null) {
            loadConversations()
        } else if (messagesJob?.isActive != true) {
            loadMessages(conversation.id)
        }
    }

    fun updateReply(text: String) {
        _uiState.value = _uiState.value.copy(replyText = text)
    }

    fun sendMessage() {
        val state = _uiState.value
        val convo = state.selectedConversation ?: return
        val draft = state.replyText
        if (draft.isBlank() || state.isSending) return

        _uiState.value = state.copy(isSending = true, error = null)
        viewModelScope.launch {
            val result = inboxRepository.sendMessage(convo.id, draft.trim())
            val current = _uiState.value
            val stillSelected = current.selectedConversation?.id == convo.id
            _uiState.value = current.copy(
                isSending = false,
                replyText = if (stillSelected && current.replyText == draft && result is StarXResult.Success && result.data) {
                    ""
                } else current.replyText,
                error = if (stillSelected) (result as? StarXResult.Error)?.message else current.error
            )
            if (stillSelected) {
                loadMessages(convo.id)
            }
        }
    }

    fun toggleControlMode(controlMode: String, handoffReason: String? = null) {
        val convo = _uiState.value.selectedConversation ?: return
        if (_uiState.value.isUpdatingControl) return
        _uiState.value = _uiState.value.copy(isUpdatingControl = true, error = null)
        viewModelScope.launch {
            val result = inboxRepository.updateControlMode(convo.id, controlMode, handoffReason)
            val current = _uiState.value
            val updated = convo.copy(controlMode = controlMode, handoffReason = handoffReason)
            val accepted = result is StarXResult.Success && result.data
            val stillSelected = current.selectedConversation?.id == convo.id
            val list = if (accepted) current.conversations.map { if (it.id == convo.id) updated else it } else current.conversations
            _uiState.value = current.copy(
                isUpdatingControl = false,
                selectedConversation = if (accepted && stillSelected) updated else current.selectedConversation,
                conversations = list,
                filteredConversations = filterConversations(list, current.selectedChannel, current.searchQuery),
                error = if (stillSelected && !accepted) {
                    (result as? StarXResult.Error)?.message ?: "The conversation mode could not be updated."
                } else current.error
            )
        }
    }

    fun requestAiSuggestedDraft(hint: String? = null) {
        val convo = _uiState.value.selectedConversation ?: return
        if (_uiState.value.isSuggestingDraft) return
        _uiState.value = _uiState.value.copy(isSuggestingDraft = true, error = null)
        suggestionJob = viewModelScope.launch {
            when (val res = inboxRepository.suggestReply(convo.id, hint)) {
                is StarXResult.Success -> {
                    _uiState.value = _uiState.value.copy(
                        isSuggestingDraft = false,
                        suggestedDraft = res.data.draft,
                        suggestedProvider = res.data.provider
                    )
                }
                is StarXResult.Error -> {
                    _uiState.value = _uiState.value.copy(
                        isSuggestingDraft = false,
                        error = res.message
                    )
                }
                StarXResult.Loading -> Unit
            }
        }
    }

    fun consumeSuggestedDraft() {
        _uiState.value = _uiState.value.copy(suggestedDraft = null)
    }

    fun setChannelFilter(channel: String) {
        _uiState.value = _uiState.value.copy(
            selectedChannel = channel,
            filteredConversations = filterConversations(_uiState.value.conversations, channel, _uiState.value.searchQuery)
        )
    }

    fun setSearchQuery(query: String) {
        _uiState.value = _uiState.value.copy(
            searchQuery = query,
            filteredConversations = filterConversations(_uiState.value.conversations, _uiState.value.selectedChannel, query)
        )
    }

    private fun filterConversations(list: List<Conversation>, channel: String, query: String): List<Conversation> {
        return list.filter { convo ->
            val matchesChannel = channel == "All" || convo.channel.equals(channel, ignoreCase = true)
            val matchesQuery = query.isBlank() || convo.customerName.contains(query, ignoreCase = true) ||
                    (convo.lastMessage?.contains(query, ignoreCase = true) == true)
            matchesChannel && matchesQuery
        }
    }
}
