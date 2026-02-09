let allProducts = [];

document.addEventListener('DOMContentLoaded', async () => {
    const blogContainer = document.getElementById('blog-container');
    const typeFilter = document.getElementById('type-filter');
    const subTypeFilter = document.getElementById('sub-type-filter');
    const cityFilter = document.getElementById('city-filter');
    const authSection = document.getElementById('auth-section');
    // const emailForm = document.getElementById('email-form');
    const sendMessageModal = new bootstrap.Modal(document.getElementById('sendMessageModal'));
    let currentProductId = null;
    let currentReceiverId = null;

    blogContainer.innerHTML = '<div style="text-align: center; color: #6c757d; font-size: 1.2rem; margin: 20px;">Chargement en cours...</div>';

    // emailForm.addEventListener('submit', (e) => {
    //     e.preventDefault();
    //     const subject = encodeURIComponent(document.getElementById('email-subject').value.trim());
    //     window.location.href = `mailto:serviciorio@hotmail.com?subject=${subject}`;
    // });

    // Vérifier l'utilisateur connecté
    const { data: { user } } = await supabaseClient.auth.getUser();
    const isAuthenticated = !!user;

    // --- MISE À JOUR : Gérer l'affichage de la section authentification ---
    if (isAuthenticated) {
        const { data: businessProfile } = await supabaseClient.from('businesses').select('company_name, logo_url').eq('id', user.id).single();
        if (businessProfile) {
            authSection.innerHTML = `
            <div class="user-profile">
                <div class="d-flex justify-content-center align-items-center">
                    <img src="${businessProfile.logo_url || 'https://via.placeholder.com/30'}" alt="${businessProfile.company_name}">
                    &nbsp;<span style="font-size: 1rem;">${businessProfile.company_name}</span>
                </div>
                <a href="#" class="logout-btn nav-link" id="logout-btn">Déconnexion</a>
            </div>`;
        } else {
            const { data: simpleProfile } = await supabaseClient.from('profiles').select('first_name, last_name, photo').eq('id', user.id).single();
            if (simpleProfile) {
                const fullName = `${simpleProfile.first_name || ''} ${simpleProfile.last_name || ''}`.trim();
                authSection.innerHTML = `
                <div class="user-profile">
                    <div class="d-flex justify-content-center align-items-center">
                        <img src="${simpleProfile.photo || 'https://via.placeholder.com/30'}" alt="${fullName}">
                        &nbsp;<span style="font-size: 1rem;">${fullName}</span>
                    </div>
                    <a href="#" class="logout-btn nav-link" id="logout-btn">Déconnexion</a>
                </div>`;
            } else {
                authSection.innerHTML = '<a href="login.html" class="auth-btn nav-link">Connexion/Inscription</a>';
            }
        }
        document.getElementById('logout-btn').addEventListener('click', async (e) => { e.preventDefault(); await logout(); });
    } else {
        authSection.innerHTML = '<a href="login.html" class="auth-btn nav-link">Connexion/Inscription</a>';
    }

    // Charger tous les produits non supprimés
    const { data: products, error: productsError } = await supabaseClient
        .from('products')
        .select('id, name, type, sub_type, price, description, cities, media, media_types, created_at, contact_whatsapp, contact_email, user_id')
        .eq('is_deleted', 'non')
        .order('created_at', { ascending: false });

    if (productsError) { console.error('Products fetch error:', productsError); return; }
    if (!products || products.length === 0) {
        blogContainer.innerHTML = '<p>Aucun produit publié.</p>';
        [typeFilter, subTypeFilter, cityFilter].forEach(f => f.disabled = true);
        return;
    }

    // --- MISE À JOUR : Créer un cache unifié pour les utilisateurs ---
    const userIds = [...new Set(products.map(p => p.user_id))];
    const profileMap = {};
    if (userIds.length > 0) {
        const { data: simpleProfiles } = await supabaseClient.from('profiles').select('id, first_name, last_name, photo').in('id', userIds);
        const { data: businessProfiles } = await supabaseClient.from('businesses').select('id, company_name, logo_url').in('id', userIds);
        userIds.forEach(id => {
            const business = businessProfiles?.find(p => p.id === id);
            const simple = simpleProfiles?.find(p => p.id === id);
            if (business) profileMap[id] = { name: business.company_name, photo: business.logo_url };
            else if (simple) profileMap[id] = { name: `${simple.first_name || ''} ${simple.last_name || ''}`.trim(), photo: simple.photo };
            else profileMap[id] = { name: 'Utilisateur', photo: 'https://via.placeholder.com/30' };
        });
    }

    // Charger les likes
    const { data: likes } = await supabaseClient.from('likes').select('product_id, user_id');
    const likesCount = likes.reduce((acc, like) => { acc[like.product_id] = (acc[like.product_id] || 0) + 1; return acc; }, {});
    const userLikes = isAuthenticated ? new Set(likes.filter(like => like.user_id === user.id).map(like => like.product_id)) : new Set();

    allProducts = products.map(product => ({ ...product, likes: likesCount[product.id] || 0, isLiked: userLikes.has(product.id) }));

    // Remplir les filtres
    [...new Set(products.map(p => p.type))].sort().forEach(type => typeFilter.add(new Option(type, type)));
    [...new Set(products.map(p => p.sub_type))].sort().forEach(sub => subTypeFilter.add(new Option(sub, sub)));
    [...new Set(products.flatMap(p => p.cities))].sort().forEach(city => cityFilter.add(new Option(city, city)));

    // Fonction pour afficher les produits
    const renderProducts = (productsToRender) => {
    blogContainer.innerHTML = '';
    if (productsToRender.length === 0) {
        blogContainer.innerHTML = '<p class="text-center w-100 aucun-produit">Aucun produit trouvé.</p>';
        return;
    }

    
    productsToRender.forEach((product) => {
        const author = profileMap[product.user_id] || { name: 'Vendeur', photo: 'https://via.placeholder.com/30' };

        function getProductDetailUrl(currentUrl) {
            if (currentUrl.includes("products")) {
                return currentUrl.replace("products", `product-detail.html?id=${product.id}`);
            }
            return currentUrl; // aucune modification
        }



        const whatsappMessage = encodeURIComponent(`Salut, je suis intéressé par votre produit : ${product.name}\nLien : ${getProductDetailUrl(window.location.href)}`);
        const createdAt = new Date(product.created_at).toLocaleDateString('fr-FR');
       
        const card = document.createElement('div');
        card.className = 'product-card col-sm-12'; 
        
        
        card.innerHTML = `
            <div id="prod-carousel-${product.id}" class="carousel slide" data-bs-ride="carousel">
                <div class="carousel-inner">
                    ${product.media.map((m, i) => `
                        <div class="carousel-item ${i === 0 ? 'active' : ''}">
                            ${product.media_types[i] === 'video' ? `<video src="${m}" muted loop playsinline></video>` : `<img src="${m}" alt="${product.name}">`}
                        </div>`).join('')}
                </div>
                ${product.media.length > 1 ? `
                    <button class="carousel-control-prev" type="button" data-bs-target="#prod-carousel-${product.id}" data-bs-slide="prev"><span class="carousel-control-prev-icon"></span></button>
                    <button class="carousel-control-next" type="button" data-bs-target="#prod-carousel-${product.id}" data-bs-slide="next"><span class="carousel-control-next-icon"></span></button>
                ` : ''}
            </div>

            <div class="card-body">
                <div class="d-flex justify-content-between align-items-center mb-2">
                    <a href="avisprofile.html?id=${product.user_id}" class="author-info d-flex align-items-center text-decoration-none text-dark">
                        <img src="${author.photo}" class="author-pic">
                        <span class="author-name">${author.name}</span>
                    </a>
                    
                    <span class="reactions ${product.isLiked ? 'liked' : ''}" id="like-btn-${product.id}" style="cursor:pointer;">
                        <i class="fas fa-heart"></i> <span class="like-count">${product.likes}</span>
                    </span>
                </div>
                
                <h5 class="product-name" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${product.name}</h5>
    
                <div class="d-flex justify-content-between align-items-center">
                    <span class="price" style="color: #007bff; font-weight: bold; margin-bottom: 0;">${product.price}₱</span>
                    <span class="date small text-muted">${createdAt}</span>
                </div>

                <div class="d-flex gap-2 mt-3">
                    <a href="product-detail.html?id=${product.id}" class="btn-detail">Détails</a>
                    
                    <div class="dropdown flex-grow-1">
                        <button class="order-btn btn-sm w-100 dropdown-toggle" type="button" data-bs-toggle="dropdown" style="border-radius: 8px;">
                            Commander
                        </button>
                        <ul class="dropdown-menu dropdown-menu-end">
                            ${product.contact_whatsapp ? `<li><a class="dropdown-item" href="https://wa.me/${product.contact_whatsapp}?text=${whatsappMessage}" target="_blank">WhatsApp</a></li>` : ''}
                            ${product.contact_email ? `<li><a class="dropdown-item" href="mailto:${product.contact_email}?subject=Commande%20${encodeURIComponent(product.name)}">Email</a></li>` : ''}
                            <li><hr class="dropdown-divider"></li>
                            <li><a class="dropdown-item message-option" href="#" data-id="${product.id}" data-user="${product.user_id}">Message</a></li>
                        </ul>
                    </div>
                </div>
            </div>`;
            
        blogContainer.appendChild(card);

        // Initialisation Bootstrap Carousel
        if (product.media.length > 1) new bootstrap.Carousel(document.getElementById(`prod-carousel-${product.id}`));

        // Gestion des Likes (Logique identique à l'accueil)
        const likeBtn = document.getElementById(`like-btn-${product.id}`);
        if (likeBtn && isAuthenticated) {
            likeBtn.addEventListener('click', async (e) => {
                e.preventDefault(); // Empêche de cliquer sur le lien du parent si besoin
                const countEl = likeBtn.querySelector('.like-count');
                const isLiked = likeBtn.classList.contains('liked');
                const action = isLiked 
                    ? supabaseClient.from('likes').delete().match({ user_id: user.id, product_id: product.id })
                    : supabaseClient.from('likes').insert({ user_id: user.id, product_id: product.id });
                const { error } = await action;
                if (!error) {
                    likeBtn.classList.toggle('liked');
                    countEl.textContent = parseInt(countEl.textContent) + (isLiked ? -1 : 1);
                }
            });
        }

        // Gestion du bouton Message
        const msgOption = card.querySelector('.message-option');
        if (msgOption) {
            msgOption.addEventListener('click', (e) => {
                e.preventDefault();
                if (!isAuthenticated) { window.location.href = 'login.html'; return; }
                currentProductId = product.id;
                currentReceiverId = product.user_id;
                document.getElementById('modal-product-name').textContent = product.name;
                sendMessageModal.show();
            });
        }
    });
};

    // Gérer l'envoi de message (logique inchangée)
    document.getElementById('send-message-btn').addEventListener('click', async () => {
        if (!isAuthenticated) { window.location.href = 'login.html'; return; }
        const content = document.getElementById('message-content').value.trim();
        if (!content || !currentProductId || !currentReceiverId) return;

        document.getElementById('send-message-btn').disabled = true;
        document.getElementById('send-loading').style.display = 'block';

        const { error } = await supabaseClient.from('messages').insert({ sender_id: user.id, receiver_id: currentReceiverId, product_id: currentProductId, content });
        
        document.getElementById('send-loading').style.display = 'none';
        if (error) {
             alert("Erreur lors de l'envoi: " + error.message);
        } else {
            document.getElementById('send-success').style.display = 'block';

            setTimeout(() => {
                document.getElementById('send-success').style.display = 'none';
            }, 1000);

            setTimeout(() => sendMessageModal.hide(), 1000);

            
        }
        document.getElementById('send-message-btn').disabled = false;
    });

    // Fonction pour filtrer les produits
    const filterProducts = () => {
        const selectedType = typeFilter.value;
        const selectedSubType = subTypeFilter.value;
        const selectedCity = cityFilter.value;
        const filtered = allProducts.filter(p => 
            (!selectedType || p.type === selectedType) &&
            (!selectedSubType || p.sub_type === selectedSubType) &&
            (!selectedCity || p.cities.includes(selectedCity))
        );
        renderProducts(filtered);
    };

    renderProducts(allProducts);
    [typeFilter, subTypeFilter, cityFilter].forEach(f => f.addEventListener('change', filterProducts));
});
