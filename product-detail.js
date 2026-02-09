document.addEventListener('DOMContentLoaded', async () => {
    const params = new URLSearchParams(window.location.search);
    const productId = params.get('id');

    if (!productId) {
        window.location.href = 'index.html';
        return;
    }

    // 1. Récupérer les détails du produit
    const { data: product, error } = await supabaseClient
        .from('products')
        .select('*')
        .eq('id', productId)
        .single();

    if (error || !product) {
        document.getElementById('loading-detail').innerText = "Produit introuvable.";
        return;
    }

    // 2. Récupérer les informations du vendeur (Logique unifiée Business/Profil)
    let authorData = { name: 'Utilisateur', photo: 'https://via.placeholder.com/45' };
    
    // Test si c'est une entreprise
    const { data: business } = await supabaseClient
        .from('businesses')
        .select('company_name, logo_url')
        .eq('id', product.user_id)
        .single();

    if (business) {
        authorData = { 
            name: business.company_name, 
            photo: business.logo_url || authorData.photo 
        };
    } else {
        // Test si c'est un profil particulier
        const { data: profile } = await supabaseClient
            .from('profiles')
            .select('first_name, last_name, photo')
            .eq('id', product.user_id)
            .single();
        if (profile) {
            authorData = { 
                name: `${profile.first_name || ''} ${profile.last_name || ''}`.trim(), 
                photo: profile.photo || authorData.photo 
            };
        }
    }

    // 3. Remplir l'interface utilisateur (UI)
    document.getElementById('loading-detail').classList.add('hidden');
    document.getElementById('product-detail-content').classList.remove('hidden');

    // Textes de base
    document.getElementById('det-name').textContent = product.name;
    document.getElementById('det-price').textContent = product.price;
    document.getElementById('det-description').textContent = product.description;
    document.getElementById('det-category').textContent = `${product.type} > ${product.sub_type}`;
    document.getElementById('det-cities').textContent = product.cities.join(', ');
    document.getElementById('det-date').textContent = new Date(product.created_at).toLocaleDateString('fr-FR');

    // Infos vendeur
    document.getElementById('det-author-name').textContent = authorData.name;
    document.getElementById('det-author-pic').src = authorData.photo;

    // 4. Gestion du Carrousel (Images et Vidéos)
    const carouselInner = document.getElementById('carousel-inner');
    if (product.media && product.media.length > 0) {
        product.media.forEach((url, i) => {
            const div = document.createElement('div');
            div.className = `carousel-item ${i === 0 ? 'active' : ''}`;
            
            if (product.media_types[i] === 'video') {
                div.innerHTML = `
                    <video src="${url}" class="d-block w-100" controls playsinline></video>
                `;
            } else {
                div.innerHTML = `
                    <img src="${url}" class="d-block w-100" alt="${product.name}">
                `;
            }
            carouselInner.appendChild(div);
        });
    }

    // Masquer les flèches du carrousel s'il n'y a qu'un seul média
    if (product.media.length <= 1) {
        document.querySelectorAll('.carousel-control-prev, .carousel-control-next').forEach(el => el.style.display = 'none');
    }

    // 5. Options de commande (Dropdown)
    const orderOptions = document.getElementById('det-order-options');
    const whatsappMsg = encodeURIComponent(`Bonjour, je suis intéressé par votre produit : ${product.name}\nLien : ${window.location.href}`);
    
    let optionsHtml = '';

    if (product.contact_whatsapp) {
        optionsHtml += `
            <li>
                <a class="dropdown-item py-3" href="https://wa.me/${product.contact_whatsapp}?text=${whatsappMsg}" target="_blank">
                    <i class="fab fa-whatsapp text-success me-2"></i> via WhatsApp
                </a>
            </li>`;
    }

    if (product.contact_email) {
        optionsHtml += `
            <li>
                <a class="dropdown-item py-3" href="mailto:${product.contact_email}?subject=Commande: ${encodeURIComponent(product.name)}">
                    <i class="fas fa-envelope text-danger me-2"></i> via Email
                </a>
            </li>`;
    }

    // Option Message Interne (si l'utilisateur est connecté et n'est pas le vendeur)
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (user && user.id !== product.user_id) {
        optionsHtml += `
            <!--  <li><hr class="dropdown-divider"></li> -->
            <li>
                <a class="dropdown-item py-3" href="#" id="detail-msg-btn">
                    <i class="fas fa-comment-dots text-primary me-2"></i> Message privé
                </a>
            </li>`;
    }

    orderOptions.innerHTML = optionsHtml;

    // Logique pour le bouton message privé (ouvre une modale ou redirige)
    // --- LOGIQUE DE MESSAGERIE INTERNE ---
    const msgBtn = document.getElementById('detail-msg-btn');
    const sendMessageModalElement = document.getElementById('sendMessageModal');
    const sendMessageModal = new bootstrap.Modal(sendMessageModalElement);
    const sendMessageBtn = document.getElementById('send-message-btn');

    if (msgBtn) {
        msgBtn.addEventListener('click', (e) => {
            e.preventDefault();
            // Pré-remplir le message
            document.getElementById('message-content').value = `Bonjour, je souhaite en savoir plus sur votre produit "${product.name}".`;
            document.getElementById('send-loading').style.display = 'none';
            document.getElementById('send-success').style.display = 'none';
            sendMessageModal.show();
        });
    }

    if (sendMessageBtn) {
        sendMessageBtn.addEventListener('click', async () => {
            const content = document.getElementById('message-content').value.trim();
            const { data: { user } } = await supabaseClient.auth.getUser();

            if (!content) return;
            
            sendMessageBtn.disabled = true;
            document.getElementById('send-loading').style.display = 'block';

            const { error } = await supabaseClient.from('messages').insert({
                sender_id: user.id,
                receiver_id: product.user_id,
                product_id: product.id,
                content: content
            });

            document.getElementById('send-loading').style.display = 'none';
            if (error) {
                alert("Erreur lors de l'envoi: " + error.message);
                sendMessageBtn.disabled = false;
            } else {
                document.getElementById('send-success').style.display = 'block';
                setTimeout(() => {
                    sendMessageModal.hide();
                    sendMessageBtn.disabled = false;
                }, 1500);
            }
        });
    }

    
});