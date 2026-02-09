document.addEventListener('DOMContentLoaded', () => {
    // --- Éléments du DOM pour la recherche ---
    const citySearchInput = document.getElementById('citySearch');
    const citySuggestions = document.getElementById('citySuggestions');
    const productSearchInput = document.getElementById('productSearch');
    const productSuggestions = document.getElementById('productSuggestions');
    const clearSearchBtn = document.getElementById('clearSearchBtn');

    const searchResultsSection = document.getElementById('search-results-section');
    const searchResultsContainer = document.getElementById('search-results-container');
    const originalProductsSections = document.getElementById('original-products-sections');

    // --- Variables globales pour la recherche ---
    let profilesMap = {}; // Cache unifié pour les profils simples et entreprise
    let isAuthenticated = false;
    let currentUser = null;

    // Récupère la modale de message une seule fois
    const sendMessageModalElement = document.getElementById('sendMessageModal');
    const sendMessageModal = new bootstrap.Modal(sendMessageModalElement);

    // Vérifier l'état de l'authentification au chargement
    supabaseClient.auth.getUser().then(({ data: { user } }) => {
        if (user) {
            isAuthenticated = true;
            currentUser = user;
        }
    });

    // Fonction utilitaire pour éviter les appels excessifs à la BDD
    const debounce = (func, delay) => {
        let timeout;
        return (...args) => {
            clearTimeout(timeout);
            timeout = setTimeout(() => func.apply(this, args), delay);
        };
    };

    // Fonction pour attacher toutes les fonctionnalités à une carte
    const initializeCardFunctionality = (card, product) => {
    // 1. Initialiser le carrousel
    const carouselElement = card.querySelector('.carousel');
    if (carouselElement && product.media.length > 1) {
        new bootstrap.Carousel(carouselElement);
    }

    // 2. Initialiser le menu déroulant
    const dropdownElement = card.querySelector('.dropdown-toggle');
    if (dropdownElement) {
        new bootstrap.Dropdown(dropdownElement);
    }

    // 3. Gérer la fonctionnalité "Message"
    const messageOption = card.querySelector('.message-option');
    if (messageOption) {
        messageOption.addEventListener('click', (e) => {
            e.preventDefault();
            if (!isAuthenticated) {
                window.location.href = 'login.html';
                return;
            }
            const event = new CustomEvent('prepare-message', {
                detail: {
                    productId: product.id,
                    receiverId: product.user_id,
                    productName: product.name
                }
            });
            sendMessageModalElement.dispatchEvent(event);
            sendMessageModal.show();
        });
    }

    // 4. Gérer la fonctionnalité "Like"
    const reactions = card.querySelector('.reactions');
    if (reactions && isAuthenticated) {
        reactions.addEventListener('click', async () => {
            const likeCountElement = reactions.querySelector('.like-count');
            let currentLikes = parseInt(likeCountElement.textContent);

            if (reactions.classList.contains('liked')) {
                const { error } = await supabaseClient.from('likes').delete().match({ user_id: currentUser.id, product_id: product.id });
                if (!error) {
                    reactions.classList.remove('liked');
                    likeCountElement.textContent = currentLikes - 1;
                }
            } else {
                const { error } = await supabaseClient.from('likes').insert({ user_id: currentUser.id, product_id: product.id });
                if (!error) {
                    reactions.classList.add('liked');
                    likeCountElement.textContent = currentLikes + 1;
                }
            }
        });
    }
    
    // NOTE: Les fonctions toggleContent pour description et villes ont été supprimées 
    // car ces éléments ne sont plus affichés sur la carte de recherche.
};

    // Fonction pour afficher les résultats de la recherche (MISE À JOUR)
    const displaySearchResults = (products) => {
    searchResultsContainer.innerHTML = '';
    if (!products || products.length === 0) {
        searchResultsContainer.innerHTML = '<p class="text-center w-100 my-5">Aucun produit trouvé.</p>';
        return;
    }

    products.forEach((product) => {
        const author = profilesMap[product.user_id] || { name: 'Vendeur', photo: 'https://via.placeholder.com/30' };
        const createdAt = new Date(product.created_at).toLocaleDateString('fr-FR');
        const whatsappMessage = encodeURIComponent(`Bonjour, je suis intéressé par votre produit : ${product.name} (${product.price}₱)`);
        
        const card = document.createElement('div');
        card.className = 'product-card';
        
        card.innerHTML = `
            <div id="search-carousel-${product.id}" class="carousel slide" data-bs-ride="carousel">
                <div class="carousel-inner">
                    ${product.media.map((m, i) => `
                        <div class="carousel-item ${i === 0 ? 'active' : ''}">
                            ${product.media_types[i] === 'video' ? `<video src="${m}" muted loop playsinline></video>` : `<img src="${m}">`}
                        </div>`).join('')}
                </div>
                ${product.media.length > 1 ? `
                    <button class="carousel-control-prev" type="button" data-bs-target="#search-carousel-${product.id}" data-bs-slide="prev">
                        <span class="carousel-control-prev-icon" aria-hidden="true"></span>
                    </button>
                    <button class="carousel-control-next" type="button" data-bs-target="#search-carousel-${product.id}" data-bs-slide="next">
                        <span class="carousel-control-next-icon" aria-hidden="true"></span>
                    </button>
                ` : ''}
            </div>
            <div class="card-body">
                <div class="d-flex justify-content-between align-items-center mb-2">
                    <div class="author-info d-flex align-items-center">
                        <img src="${author.photo}" class="rounded-circle me-2" width="25" height="25" style="object-fit:cover;">
                        <span class="small text-muted">${author.name}</span>
                    </div>
                    <span class="reactions ${product.isLiked ? 'liked' : ''}" style="cursor:pointer;" id="search-like-${product.id}">
                        <i class="fas fa-heart"></i> <span class="like-count">${product.likes}</span>
                    </span>
                </div>
                
                <h5 class="product-name-title">${product.name}</h5>
                <div class="d-flex justify-content-between align-items-center">
                    <span class="mb-3 product-price-simple">${product.price}₱</span>
                    <span class="date small text-muted">${createdAt}</span>
                </div>

                <div class="card-buttons-group">
                    <a href="product-detail.html?id=${product.id}" class="btn btn-outline-primary btn-sm flex-grow-1">Détails</a>
                    
                    <div class="dropdown flex-grow-1">
                        <button class="btn btn-primary btn-sm w-100 dropdown-toggle" type="button" data-bs-toggle="dropdown">
                            Commander
                        </button>
                        <ul class="dropdown-menu dropdown-menu-end">
                            ${product.contact_whatsapp ? `<li><a class="dropdown-item" href="https://wa.me/${product.contact_whatsapp}?text=${whatsappMessage}" target="_blank"><i class="fab fa-whatsapp text-success me-2"></i> WhatsApp</a></li>` : ''}
                            ${product.contact_email ? `<li><a class="dropdown-item" href="mailto:${product.contact_email}?subject=Commande%20${encodeURIComponent(product.name)}"><i class="fas fa-envelope text-danger me-2"></i> Email</a></li>` : ''}
                            <li><hr class="dropdown-divider"></li>
                            <li><a class="dropdown-item message-option" href="#" data-id="${product.id}" data-user="${product.user_id}" data-name="${product.name}"><i class="fas fa-comment text-primary me-2"></i> Message Interne</a></li>
                        </ul>
                    </div>
                </div>
            </div>`;
            
        searchResultsContainer.appendChild(card);

        // --- Initialisation des fonctionnalités JS pour chaque carte ---

        // 1. Carrousel
        if (product.media.length > 1) {
            new bootstrap.Carousel(document.getElementById(`search-carousel-${product.id}`));
        }

        // 2. Gestion du clic "Message Interne"
        const msgBtn = card.querySelector('.message-option');
        if (msgBtn) {
            msgBtn.addEventListener('click', (e) => {
                e.preventDefault();
                if (!isAuthenticated) { window.location.href = 'login.html'; return; }
                
                // On déclenche l'événement pour préparer la modale (comme dans index.js)
                const event = new CustomEvent('prepare-message', {
                    detail: { productId: product.id, receiverId: product.user_id, productName: product.name }
                });
                sendMessageModalElement.dispatchEvent(event);
                sendMessageModal.show();
            });
        }

        // 3. Gestion des Likes
        const likeBtn = document.getElementById(`search-like-${product.id}`);
        if (likeBtn && isAuthenticated) {
            likeBtn.addEventListener('click', async () => {
                const countEl = likeBtn.querySelector('.like-count');
                const isLiked = likeBtn.classList.contains('liked');
                
                const action = isLiked 
                    ? supabaseClient.from('likes').delete().match({ user_id: currentUser.id, product_id: product.id })
                    : supabaseClient.from('likes').insert({ user_id: currentUser.id, product_id: product.id });

                const { error } = await action;
                if (!error) {
                    likeBtn.classList.toggle('liked');
                    countEl.textContent = parseInt(countEl.textContent) + (isLiked ? -1 : 1);
                }
            });
        }
    });
};


    // Fonction principale pour lancer la recherche (MISE À JOUR)
    const performSearch = async () => {
        const cityValue = citySearchInput.value.trim();
        const searchValue = productSearchInput.value.trim();

        if (!cityValue && !searchValue) {
            originalProductsSections.style.display = 'block';
            searchResultsSection.style.display = 'none';
            return;
        }

        originalProductsSections.style.display = 'none';
        searchResultsSection.style.display = 'block';
        searchResultsContainer.innerHTML = '<div class="text-center w-100 my-5"><div class="spinner-border text-primary" role="status"><span class="visually-hidden">Loading...</span></div></div>';

        let query = supabaseClient
            .from('products')
            .select('*, likes(user_id)')
            .eq('is_deleted', 'non');

        if (cityValue) {
            query = query.contains('cities', [cityValue]);
        }
        if (searchValue) {
            query = query.or(`name.ilike.%${searchValue}%,type.ilike.%${searchValue}%,sub_type.ilike.%${searchValue}%`);
        }

        const { data: products, error } = await query;

        if (error) {
            console.error('Erreur de recherche:', error);
            searchResultsContainer.innerHTML = '<p class="text-center w-100 text-danger">Erreur lors de la recherche.</p>';
            return;
        }

        // --- MISE À JOUR : Logique pour récupérer les deux types de profils ---
        const userIds = [...new Set(products.map(p => p.user_id))];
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
            
            // Vider la map avant de la reconstruire
            profilesMap = {};

            // Construire la map unifiée
            userIds.forEach(id => {
                const business = businessProfiles?.find(p => p.id === id);
                const simple = simpleProfiles?.find(p => p.id === id);

                if (business) {
                    profilesMap[id] = { name: business.company_name, photo: business.logo_url };
                } else if (simple) {
                    profilesMap[id] = { name: `${simple.first_name || ''} ${simple.last_name || ''}`.trim(), photo: simple.photo };
                } else {
                    profilesMap[id] = { name: 'Utilisateur', photo: 'https://via.placeholder.com/30' };
                }
            });
        }
        // --- FIN DE LA MISE À JOUR ---

        const finalProducts = products.map(p => ({
            ...p,
            likes: p.likes.length,
            isLiked: isAuthenticated ? p.likes.some(like => like.user_id === currentUser.id) : false
        }));

        displaySearchResults(finalProducts);
    };

    // --- Écouteurs d'événements (inchangés) ---
    citySearchInput.addEventListener('input', debounce(async (e) => {
        const query = e.target.value.trim().toLowerCase();
        if (query.length < 2) {
            citySuggestions.style.display = 'none';
            return;
        }
        const { data, error } = await supabaseClient.rpc('get_distinct_cities');
        if (error) return;

        const matchingCities = data.map(c => c.city).filter(city => city.toLowerCase().includes(query)).slice(0, 5);
        
        citySuggestions.innerHTML = '';
        if (matchingCities.length > 0) {
            matchingCities.forEach(city => {
                const item = document.createElement('div');
                item.className = 'suggestion-item';
                item.textContent = city;
                item.addEventListener('click', () => {
                    citySearchInput.value = city;
                    citySuggestions.style.display = 'none';
                    performSearch();
                });
                citySuggestions.appendChild(item);
            });
            citySuggestions.style.display = 'block';
        } else {
            citySuggestions.style.display = 'none';
        }
    }, 300));
    
    citySearchInput.addEventListener('keydown', (e) => { if(e.key === 'Enter') performSearch(); });
    productSearchInput.addEventListener('input', debounce(performSearch, 500));
    productSearchInput.addEventListener('keydown', (e) => { if(e.key === 'Enter') performSearch(); });

    clearSearchBtn.addEventListener('click', () => {
        citySearchInput.value = '';
        productSearchInput.value = '';
        originalProductsSections.style.display = 'block';
        searchResultsSection.style.display = 'none';
    });

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.search-wrapper')) {
            citySuggestions.style.display = 'none';
            productSuggestions.style.display = 'none';
        }
    });
});

const searchInput = document.getElementById('productSearch');
const clearBtn = document.getElementById('clearSearchBtn');

clearBtn.addEventListener('click', () => {
    searchInput.value = "";
    searchInput.focus();
});