document.addEventListener('DOMContentLoaded', async () => {
    // --- Éléments du DOM ---
    const conversationList = document.getElementById('conversation-list');
    const messageList = document.getElementById('message-list');
    const chatHeader = document.getElementById('chat-header');
    const messageForm = document.getElementById('message-form');
    const unreadIndicator = document.getElementById('unread-indicator');
    const sendMessageButton = messageForm.querySelector('button[type="submit"]');
    const sendIcon = sendMessageButton.querySelector('i');
    const loadingIcon = document.createElement('i');
    loadingIcon.className = "fas fa-spinner fa-spin";

    // Vues
    const conversationListView = document.getElementById('conversation-list-view');
    const chatView = document.getElementById('chat-view');

    // Boutons et Barre latérale
    const chatToggleButton = document.getElementById('chat-toggle-button');
    const messagingSidebar = document.getElementById('messaging-sidebar');
    const closeChatSidebarButton = document.getElementById('close-chat-sidebar');
    const backToListBtn = document.getElementById('back-to-list-btn');

    // --- Variables d'état ---
    let currentProductId = null;
    let currentReceiverId = null;
    let conversationsCache = {};
    let usersCache = {};
    let currentUser = null;

    // --- Logique de la barre latérale et des vues (MODIFIÉ POUR BOOTSTRAP) ---
    const showChatView = () => {
        conversationListView.classList.add('d-none');
        chatView.classList.remove('d-none');
        chatView.classList.add('d-flex'); // Assure que le flexbox est appliqué
    };

    const showListView = () => {
        chatView.classList.add('d-none');
        chatView.classList.remove('d-flex');
        conversationListView.classList.remove('d-none');
        currentProductId = null;
        currentReceiverId = null;
        document.querySelectorAll('.conversation-item.active').forEach(item => item.classList.remove('active'));
    };

    if (chatToggleButton) chatToggleButton.addEventListener('click', () => messagingSidebar.classList.add('open'));
    if (closeChatSidebarButton) closeChatSidebarButton.addEventListener('click', () => messagingSidebar.classList.remove('open'));
    if (backToListBtn) backToListBtn.addEventListener('click', showListView);

    // --- Fonctions de la messagerie (INCHANGÉES) ---

    const buildUsersCache = async (userIds) => {
        if (userIds.length === 0) return;
        const { data: simpleProfiles, error: simpleError } = await supabaseClient.from('profiles').select('id, first_name, last_name, photo').in('id', userIds);
        if(simpleError) console.error("Erreur cache profils:", simpleError);
        const { data: businessProfiles, error: businessError } = await supabaseClient.from('businesses').select('id, company_name, logo_url').in('id', userIds);
        if(businessError) console.error("Erreur cache entreprises:", businessError);
        userIds.forEach(id => {
            const business = businessProfiles?.find(p => p.id === id);
            const simple = simpleProfiles?.find(p => p.id === id);
            if (business) usersCache[id] = { name: business.company_name, photo: business.logo_url };
            else if (simple) usersCache[id] = { name: `${simple.first_name || ''} ${simple.last_name || ''}`.trim(), photo: simple.photo };
            else usersCache[id] = { name: 'Utilisateur', photo: 'https://placehold.co/40x40/CBD5E0/4A5568?text=??' };
        });
    };

    const loadConversations = async () => {
        if (!currentUser) return;
        conversationList.innerHTML = '<div class="p-4 text-center aucun-produit">Chargement...</div>';
        const { data: messages, error } = await supabaseClient.from('messages').select('id, content, created_at, is_read, product_id, sender_id, receiver_id').or(`sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`).order('created_at', { ascending: false });
        if (error) {
            console.error('Erreur lors du chargement des conversations:', error);
            conversationList.innerHTML = '<p class="p-4 text-danger">Erreur de chargement.</p>';
            return;
        }
        if (!messages || messages.length === 0) {
            conversationList.innerHTML = '<p class="p-4 text-center aucun-produit">Aucune conversation.</p>';
            return;
        }
        const allUserIds = [...new Set(messages.flatMap(m => [m.sender_id, m.receiver_id]))];
        await buildUsersCache(allUserIds);
        const conversations = {};
        messages.forEach(msg => {
            const otherUserId = msg.sender_id === currentUser.id ? msg.receiver_id : msg.sender_id;
            if (!otherUserId || otherUserId === currentUser.id) return;
            const key = otherUserId;
            if (!conversations[key]) {
                const otherUser = usersCache[otherUserId] || { name: 'Utilisateur', photo: 'https://placehold.co/40x40/CBD5E0/4A5568?text=??' };
                conversations[key] = {
                    other_user_id: otherUserId,
                    other_user_name: otherUser.name,
                    other_user_photo: otherUser.photo,
                    last_message: msg,
                    unread_count: 0,
                };
            }
            if (new Date(msg.created_at) > new Date(conversations[key].last_message.created_at)) {
                conversations[key].last_message = msg;
            }
            if (msg.receiver_id === currentUser.id && !msg.is_read) {
                conversations[key].unread_count += 1;
            }
        });
        conversationsCache = conversations;
        renderConversations();
    };

    const renderConversations = () => {
        const sortedConversations = Object.values(conversationsCache).sort((a, b) => new Date(b.last_message.created_at) - new Date(a.last_message.created_at));
        if (sortedConversations.length === 0) {
            conversationList.innerHTML = '<p class="p-4 text-center aucun-produit">Aucune conversation.</p>';
            return;
        }
        conversationList.innerHTML = '';
        let totalUnread = 0;
        sortedConversations.forEach(conv => {
            const convElement = document.createElement('div');
            // Utilisation des classes Bootstrap pour le flexbox
            convElement.className = 'conversation-item d-flex align-items-center justify-content-between';
            convElement.dataset.receiverId = conv.other_user_id;
            const preview = conv.last_message.content.slice(0, 30) + (conv.last_message.content.length > 30 ? '...' : '');
            convElement.innerHTML = `
                <div class="d-flex align-items-center overflow-hidden">
                    <img src="${conv.other_user_photo || 'https://placehold.co/40x40/CBD5E0/4A5568?text=??'}" alt="${conv.other_user_name}">
                    <div class="overflow-hidden">
                        <div class="name">${conv.other_user_name}</div>
                        <div class="preview previewDiscussion">${conv.last_message.sender_id === currentUser.id ? 'Vous: ' : ''}${preview}</div>
                    </div>
                </div>
                <div class="d-flex flex-column align-items-end flex-shrink-0 ms-2">
                    <div class="time timeDiscussion">${new Date(conv.last_message.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</div>
                    ${conv.unread_count > 0 ? `<span class="unread mt-1">${conv.unread_count}</span>` : ''}
                </div>
            `;
            convElement.addEventListener('click', () => {
                const { receiverId } = convElement.dataset;
                const selectedConv = conversationsCache[receiverId];
                loadMessages(receiverId, selectedConv.other_user_name, selectedConv.other_user_photo);
                document.querySelectorAll('.conversation-item.active').forEach(item => item.classList.remove('active'));
                convElement.classList.add('active');
            });
            conversationList.appendChild(convElement);
            totalUnread += conv.unread_count;
        });
        if (totalUnread > 0) {
            unreadIndicator.textContent = totalUnread > 9 ? '9+' : totalUnread;
            unreadIndicator.classList.remove('d-none');
        } else {
            unreadIndicator.classList.add('d-none');
        }
    };
    
    const loadMessages = async (receiverId, receiverName, receiverPhoto) => {
        currentReceiverId = receiverId;
        showChatView();
        const headerInfo = chatHeader.querySelector('#header-info');
        if(headerInfo) headerInfo.remove();
        const newHeaderInfo = document.createElement('div');
        newHeaderInfo.id = 'header-info';
        newHeaderInfo.className = 'd-flex align-items-center';
        newHeaderInfo.innerHTML = `<img src="${receiverPhoto || 'https://placehold.co/40x40/CBD5E0/4A5568?text=??'}" alt="${receiverName}" class="rounded-circle me-3" style="width:40px; height:40px;"><h3>${receiverName}</h3>`;
        chatHeader.appendChild(newHeaderInfo);
        messageList.innerHTML = '<div class="p-4 text-center text-muted">Chargement...</div>';
        const { data: messages, error } = await supabaseClient.from('messages').select('id, content, created_at, is_read, sender_id, product_id, receiver_id').or(`and(sender_id.eq.${currentUser.id},receiver_id.eq.${receiverId}),and(sender_id.eq.${receiverId},receiver_id.eq.${currentUser.id})`).order('created_at', { ascending: true });
        if (error) {
            console.error('Erreur chargement messages:', error);
            messageList.innerHTML = '<p class="p-4 text-danger">Erreur de chargement.</p>';
            return;
        }
        messageList.innerHTML = '';
        messages.forEach(msg => appendMessage(msg));
        messageList.scrollTop = messageList.scrollHeight;
        if (messages.length > 0) {
            currentProductId = messages[messages.length - 1].product_id;
        }
        const unreadMessagesIds = messages.filter(msg => msg.receiver_id === currentUser.id && !msg.is_read).map(msg => msg.id);
        if (unreadMessagesIds.length > 0) {
            await supabaseClient.from('messages').update({ is_read: true }).in('id', unreadMessagesIds);
            if (conversationsCache[receiverId]) {
                conversationsCache[receiverId].unread_count = 0;
                renderConversations();
            }
        }
    };

    const appendMessage = (msg) => {
        const isSent = msg.sender_id === currentUser.id;
        const messageElement = document.createElement('div');
        messageElement.classList.add('message-item', isSent ? 'sent' : 'received');
        messageElement.innerHTML = `
            <div class="content">${msg.content}</div>
            <div class="meta">${new Date(msg.created_at).toLocaleString('fr-FR', {hour: '2-digit', minute:'2-digit'})}</div>
        `;
        messageList.appendChild(messageElement);
    };

    messageForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const contentInput = document.getElementById('message-content');
        const content = contentInput.value.trim();
        if (!content || !currentReceiverId) return;
        if (!currentProductId) {
            console.error("Impossible d'envoyer le message. Le contexte du produit est manquant.");
            return;
        }
        sendMessageButton.disabled = true;
        sendIcon.classList.add('d-none');
        sendMessageButton.appendChild(loadingIcon);
        const tempMessage = {
            content: content,
            created_at: new Date().toISOString(),
            sender_id: currentUser.id,
            receiver_id: currentReceiverId,
        };
        appendMessage(tempMessage);
        messageList.scrollTop = messageList.scrollHeight;
        const { data, error } = await supabaseClient.from('messages').insert({ sender_id: currentUser.id, receiver_id: currentReceiverId, product_id: currentProductId, content, }).select().single();
        sendMessageButton.disabled = false;
        sendIcon.classList.remove('d-none');
        loadingIcon.remove();
        if (error) {
            console.error("Erreur d'envoi:", error);
            return;
        }
        await loadConversations();
        contentInput.value = '';
        contentInput.style.height = 'auto';
    });

    const messageContent = document.getElementById('message-content');
    if (messageContent) {
        messageContent.addEventListener('input', () => {
            messageContent.style.height = 'auto';
            messageContent.style.height = (messageContent.scrollHeight) + 'px';
        });
    }

    const listenToMessages = () => {
        if (!currentUser) return;
        supabaseClient.channel('public:messages').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, async (payload) => {
            const newMessage = payload.new;
            const otherUserId = newMessage.sender_id === currentUser.id ? newMessage.receiver_id : newMessage.sender_id;
            if (!usersCache[newMessage.sender_id] || !usersCache[newMessage.receiver_id]) {
                await buildUsersCache([newMessage.sender_id, newMessage.receiver_id]);
            }
            await loadConversations();
            if (otherUserId === currentReceiverId) {
                appendMessage(newMessage);
                messageList.scrollTop = messageList.scrollHeight;
            }
        }).subscribe();
    };

    const init = async () => {
        // Simule la fonction getCurrentUser(). Remplacez par votre vraie logique.
        // const getCurrentUser = async () => { return { id: 'VOTRE_USER_ID' }; };
        currentUser = await getCurrentUser();
        if (currentUser) {
            await loadConversations();
            listenToMessages();
        } else {
            console.log("Utilisateur non connecté. La messagerie ne sera pas initialisée.");
            if(chatToggleButton) chatToggleButton.classList.add('d-none');
        }
    };

    init();
});