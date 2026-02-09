document.addEventListener('DOMContentLoaded', async () => {
    const popularContainer = document.getElementById('popular-products');
    const recentContainer = document.getElementById('recent-products');
    const otherContainer = document.getElementById('other-products');
    const authSection = document.getElementById('auth-section');
    let currentProductId = null;
    let currentReceiverId = null;

    popularContainer.innerHTML = '<div style="text-align: center; color: #6c757d; font-size: 1.2rem; margin: 20px;">Chargement...</div>';
    recentContainer.innerHTML = '<div style="text-align: center; color: #6c757d; font-size: 1.2rem; margin: 20px;">Chargement...</div>';
    otherContainer.innerHTML = '<div style="text-align: center; color: #6c757d; font-size: 1.2rem; margin: 20px;">Chargement...</div>';

    // Vérifier l'utilisateur connecté
    const { data: { user } } = await supabaseClient.auth.getUser();
    const isAuthenticated = !!user;

    // --- MISE À JOUR : Gérer l'affichage de la section authentification ---
    if (isAuthenticated) {
        // Essayer de charger le profil entreprise
        const { data: businessProfile } = await supabaseClient
            .from('businesses')
            .select('company_name, logo_url')
            .eq('id', user.id)
            .single();

        if (businessProfile) {
            authSection.innerHTML = `
                <div class="user-profile">
                    <div class="d-flex justify-content-center align-items-center">
                        <img src="${businessProfile.logo_url || 'https://via.placeholder.com/30'}" alt="${businessProfile.company_name}">
                        &nbsp;<span style="font-size: 1rem;">${businessProfile.company_name}</span>
                    </div>
                    <a href="#" class="logout-btn nav-link" id="logout-btn">Déconnexion</a>
                </div>
            `;
        } else {
            // Sinon, charger le profil simple
            const { data: simpleProfile } = await supabaseClient
                .from('profiles')
                .select('first_name, last_name, photo')
                .eq('id', user.id)
                .single();
            
            if (simpleProfile) {
                const fullName = `${simpleProfile.first_name || ''} ${simpleProfile.last_name || ''}`.trim();
                authSection.innerHTML = `
                    <div class="user-profile">
                        <div class="d-flex justify-content-center align-items-center">
                            <img src="${simpleProfile.photo || 'https://via.placeholder.com/30'}" alt="${fullName}">
                            &nbsp;<span style="font-size: 1rem;">${fullName}</span>
                        </div>
                        <a href="#" class="logout-btn nav-link" id="logout-btn">Déconnexion</a>
                    </div>
                `;
            } else {
                 authSection.innerHTML = '<a href="login.html" class="auth-btn nav-link">Connexion/Inscription</a>';
            }
        }
        
        document.getElementById('logout-btn').addEventListener('click', async (e) => {
            e.preventDefault();
            await logout();
        });

    } else {
        authSection.innerHTML = '<a href="login.html" class="auth-btn nav-link">Connexion/Inscription</a>';
    }

    const sendMessageModalElement = document.getElementById('sendMessageModal');
    if (!sendMessageModalElement) {
        console.error('Modale #sendMessageModal non trouvée dans le DOM');
        return;
    }
    const sendMessageModal = new bootstrap.Modal(sendMessageModalElement);

    sendMessageModalElement.addEventListener('prepare-message', (e) => {
        const { productId, receiverId, productName } = e.detail;
        currentProductId = productId;
        currentReceiverId = receiverId;
        const messageContent = document.getElementById('message-content');
        if (messageContent) {
            messageContent.value = `Je veux en savoir plus sur votre produit '${productName}'.`;
        }
        document.getElementById('send-loading').style.display = 'none';
        document.getElementById('send-success').style.display = 'none';
    });

    // Charger tous les produits non supprimés
    const { data: products, error: productsError } = await supabaseClient
        .from('products')
        .select('id, name, type, sub_type, price, description, cities, media, media_types, created_at, contact_whatsapp, contact_email, user_id')
        .eq('is_deleted', 'non')
        .order('created_at', { ascending: false });

    if (productsError) {
        console.error('Products fetch error:', productsError);
        return;
    }
    if (!products || products.length === 0) {
        popularContainer.innerHTML = '<p>Aucun produit disponible.</p>';
        recentContainer.innerHTML = '<p>Aucun produit disponible.</p>';
        otherContainer.innerHTML = '<p>Aucun produit disponible.</p>';
        return;
    }

    // --- MISE À JOUR : Créer un cache unifié pour les utilisateurs ---
    const userIds = [...new Set(products.map(p => p.user_id))];
    const profileMap = {};

    if (userIds.length > 0) {
        // Récupérer les profils simples
        const { data: simpleProfiles } = await supabaseClient
            .from('profiles')
            .select('id, first_name, last_name, photo')
            .in('id', userIds);
        
        // Récupérer les profils entreprise
        const { data: businessProfiles } = await supabaseClient
            .from('businesses')
            .select('id, company_name, logo_url')
            .in('id', userIds);

        // Construire la map unifiée
        userIds.forEach(id => {
            const business = businessProfiles?.find(p => p.id === id);
            const simple = simpleProfiles?.find(p => p.id === id);

            if (business) {
                profileMap[id] = { name: business.company_name, photo: business.logo_url };
            } else if (simple) {
                profileMap[id] = { name: `${simple.first_name || ''} ${simple.last_name || ''}`.trim(), photo: simple.photo };
            } else {
                profileMap[id] = { name: 'Utilisateur', photo: 'https://via.placeholder.com/30' };
            }
        });
    }


    // Charger les likes
    const { data: likes } = await supabaseClient.from('likes').select('product_id, user_id');
    const likesCount = likes.reduce((acc, like) => {
        acc[like.product_id] = (acc[like.product_id] || 0) + 1;
        return acc;
    }, {});
    const userLikes = isAuthenticated ? new Set(likes.filter(like => like.user_id === user.id).map(like => like.product_id)) : new Set();

    const productsWithLikes = products.map(product => ({
        ...product,
        likes: likesCount[product.id] || 0,
        isLiked: userLikes.has(product.id)
    }));

    // Sélectionner produits
    const popularProducts = [...productsWithLikes].sort((a, b) => b.likes - a.likes).slice(0, 20);
    const recentProducts = [...productsWithLikes].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 20);
    const usedIds = new Set([...popularProducts, ...recentProducts].map(p => p.id));
    const otherProducts = productsWithLikes.filter(p => !usedIds.has(p.id)).sort(() => Math.random() - 0.5).slice(0, 20);

    // Fonction pour rendre produits
    const renderProducts = (container, productsToRender, sectionPrefix) => {
        container.innerHTML = '';
        if (productsToRender.length === 0) {
            container.innerHTML = '<p>Aucun produit dans cette catégorie.</p>';
            return;
        }

        productsToRender.forEach((product, index) => {
    // Utilisation de la map unifiée pour l'auteur
    const author = profileMap[product.user_id] || { name: 'Utilisateur', photo: 'https://via.placeholder.com/30' };
    const mediaUrl = product.media[0] || '';
    const createdAt = new Date(product.created_at).toLocaleDateString('fr-FR');
    
    // function getProductDetailUrl(currentUrl) {
    //         if (currentUrl.includes("index.html")) {
    //             return currentUrl.replace("index.html", `product-detail.html?id=${product.id}`);
    //         }
    //         return currentUrl; // aucune modification
    // }

    const whatsappMessage = encodeURIComponent(`Salut, je suis intéressé par votre produit : ${product.name}\nLien : ${window.location.href}/product-detail.html?id=${product.id}`);

    if (!product.media || !product.media_types) return;

    const card = document.createElement('div');
    card.classList.add('product-card'); // Classe pour le style des nouvelles cartes
    
    card.innerHTML = `
        <div id="${sectionPrefix}-carousel-${product.id}" class="carousel slide card-img-top" data-bs-ride="carousel">
            <div class="carousel-inner">
                ${product.media.map((item, i) => `
                    <div class="carousel-item ${i === 0 ? 'active' : ''}">
                        ${product.media_types[i] === 'video' 
                            ? `<video src="${item}" muted loop playsinline></video>` 
                            : `<img src="${item}" alt="${product.name}">`}
                    </div>`).join('')}
            </div>
            ${product.media.length > 1 ? `
                <button class="carousel-control-prev" type="button" data-bs-target="#${sectionPrefix}-carousel-${product.id}" data-bs-slide="prev"><span class="carousel-control-prev-icon"></span></button>
                <button class="carousel-control-next" type="button" data-bs-target="#${sectionPrefix}-carousel-${product.id}" data-bs-slide="next"><span class="carousel-control-next-icon"></span></button>
            ` : ''}
        </div>
        <div class="card-body">
            <div class="author-info mb-2">
                <a href="avisprofile.html?id=${product.user_id}" class="author-link">
                    <img src="${author.photo || 'https://via.placeholder.com/30'}" alt="${author.name}" class="author-pic">
                    <span class="author-name-text">${author.name}</span>
                </a>
                <span class="reactions ${product.isLiked ? 'liked' : ''}" id="${sectionPrefix}-reactions-${product.id}">
                    <i class="fas fa-heart"></i> <span class="like-count">${product.likes}</span>
                </span>
            </div>
            <h5 class="product-name-title">${product.name}</h5>
            <div class="d-flex justify-content-between align-items-center">
                <span class="mb-3 product-price-simple">${product.price}₱</span>
                <span class="date small text-muted">${createdAt}</span>
            </div>
            
            <div class="card-buttons-group">
                <a href="product-detail.html?id=${product.id}" class="btn-detail">Détails</a>
                <div class="dropdown">
                    <button class="order-btn dropdown-toggle" type="button" data-bs-toggle="dropdown">Commander</button>
                    <ul class="dropdown-menu">
                        ${product.contact_whatsapp ? `<li><a class="dropdown-item" href="https://wa.me/${product.contact_whatsapp}?text=${whatsappMessage}" target="_blank">WhatsApp</a></li>` : ''}
                        ${product.contact_email ? `<li><a class="dropdown-item" href="mailto:${product.contact_email}?subject=Commande%20${encodeURIComponent(product.name)}">Email</a></li>` : ''}
                        <li><a class="dropdown-item message-option" href="#" data-product-id="${product.id}" data-receiver-id="${product.user_id}" data-product-name="${encodeURIComponent(product.name)}">Message</a></li>
                    </ul>
                </div>
            </div>
        </div>
    `;

    container.appendChild(card);

    // Initialisation du carrousel et des likes (identique à votre code original)
    if (product.media.length > 1) new bootstrap.Carousel(document.getElementById(`${sectionPrefix}-carousel-${product.id}`));
    
    // Logique du bouton message
    const messageOption = card.querySelector('.message-option');
    if (messageOption) {
        messageOption.addEventListener('click', (e) => {
            e.preventDefault();
            if (!isAuthenticated) { window.location.href = 'login.html'; return; }
            const event = new CustomEvent('prepare-message', { detail: { productId: product.id, receiverId: product.user_id, productName: product.name } });
            sendMessageModalElement.dispatchEvent(event);
            sendMessageModal.show();
        });
    }

    // Gestion des likes
    if (isAuthenticated) {
        document.getElementById(`${sectionPrefix}-reactions-${product.id}`).addEventListener('click', async () => {
            const reactionsEl = document.getElementById(`${sectionPrefix}-reactions-${product.id}`);
            const likeCountEl = reactionsEl.querySelector('.like-count');
            const isLiked = reactionsEl.classList.contains('liked');
            const action = isLiked ? supabaseClient.from('likes').delete() : supabaseClient.from('likes').insert({ user_id: user.id, product_id: product.id });
            const { error } = await action.match({ user_id: user.id, product_id: product.id });
            if (!error) {
                likeCountEl.textContent = parseInt(likeCountEl.textContent) + (isLiked ? -1 : 1);
                reactionsEl.classList.toggle('liked');
            }
        });
    }
});
    };
    
    // Gérer l'envoi de message (logique inchangée)
    const sendMessageBtn = document.getElementById('send-message-btn');
    if (sendMessageBtn) {
        sendMessageBtn.addEventListener('click', async () => {
            const content = document.getElementById('message-content').value.trim();
            if (!content || !currentProductId || !currentReceiverId) return;
            if (currentReceiverId === user?.id) { alert("Vous ne pouvez pas vous envoyer un message."); return; }
            
            sendMessageBtn.disabled = true;
            document.getElementById('send-loading').style.display = 'block';

            const { error } = await supabaseClient.from('messages').insert({ sender_id: user.id, receiver_id: currentReceiverId, product_id: currentProductId, content });

            document.getElementById('send-loading').style.display = 'none';
            if (error) {
                alert("Erreur lors de l'envoi: " + error.message);
            } else {
                document.getElementById('send-success').style.display = 'block';
                setTimeout(() => sendMessageModal.hide(), 1000);
            }
            sendMessageBtn.disabled = false;
        });
    }

    renderProducts(popularContainer, popularProducts, 'popular');
    renderProducts(recentContainer, recentProducts, 'recent');
    renderProducts(otherContainer, otherProducts, 'other');
});
