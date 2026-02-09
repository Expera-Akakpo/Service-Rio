document.addEventListener('DOMContentLoaded', async () => {
    // --- Initialisation des éléments ---
    const form = document.getElementById('edit-profile-form');
    const successAlert = document.getElementById('success-alert');
    const errorAlert = document.getElementById('error-alert');
    const saveButton = document.getElementById('save-button');
    const spinner = saveButton.querySelector('.spinner-border');
    const photoInput = document.getElementById('photo-file');
    const avatarPreview = document.getElementById('avatar-preview');

    // --- Récupération de l'utilisateur ---
    const user = await getCurrentUser();
    if (!user) {
        window.location.href = 'login.html';
        return;
    }

    let isBusiness = false;
    let profileData = null;

    // --- Fonctions utilitaires ---
    const showAlert = (element, message) => {
        element.textContent = message;
        element.style.display = 'block';
    };
    const hideAlerts = () => {
        errorAlert.style.display = 'none';
        successAlert.style.display = 'none';
    };
    const toggleSpinner = (show) => {
        spinner.style.display = show ? 'inline-block' : 'none';
        saveButton.disabled = show;
    };

    // --- Aperçu de l'image ---
    photoInput.addEventListener('change', () => {
        const file = photoInput.files[0];
        if (file) {
            avatarPreview.src = URL.createObjectURL(file);
        }
    });

    // --- 1. CHARGEMENT DES DONNÉES DU PROFIL ---
    try {
        let { data, error } = await supabaseClient.from('businesses').select('*').eq('id', user.id).single();
        if (data) {
            isBusiness = true;
            profileData = data;
            document.getElementById('business-profile-fields').style.display = 'block';
            document.getElementById('company-name').placeholder = profileData.company_name || "Nom de l'entreprise";
            document.getElementById('phone-number').placeholder = profileData.phone_number || "Numéro de téléphone";
            avatarPreview.src = profileData.logo_url || 'https://via.placeholder.com/100';
            document.getElementById('email').value = profileData.professional_email;
        } else {
            let { data: simpleData, error: simpleError } = await supabaseClient.from('profiles').select('*').eq('id', user.id).single();
            if (simpleData) {
                isBusiness = false;
                profileData = simpleData;
                document.getElementById('simple-profile-fields').style.display = 'block';
                document.getElementById('first-name').placeholder = profileData.first_name || "Prénom";
                document.getElementById('last-name').placeholder = profileData.last_name || "Nom";
                document.getElementById('phone-number').placeholder = profileData.phone || "Numéro de téléphone";
                avatarPreview.src = profileData.photo || 'https://via.placeholder.com/100';
                document.getElementById('email').value = profileData.email;
            } else {
                throw new Error("Profil introuvable.");
            }
        }
    } catch (error) {
        showAlert(errorAlert, "Erreur lors du chargement de votre profil: " + error.message);
        saveButton.disabled = true;
    }

    // --- 2. GESTION DE LA SOUMISSION DU FORMULAIRE ---
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        hideAlerts();
        toggleSpinner(true);

        const currentPassword = document.getElementById('current-password').value;
        if (!currentPassword) {
            showAlert(errorAlert, "Veuillez entrer votre mot de passe actuel pour confirmer.");
            toggleSpinner(false);
            return;
        }

        // --- ÉTAPE 1: VÉRIFIER LE MOT DE PASSE ACTUEL ---
        const { error: passwordCheckError } = await supabaseClient.auth.signInWithPassword({
            email: user.email,
            password: currentPassword,
        });

        if (passwordCheckError) {
            showAlert(errorAlert, "Le mot de passe actuel est incorrect.");
            toggleSpinner(false);
            return;
        }

        // --- ÉTAPE 2: SI LE MOT DE PASSE EST BON, PROCÉDER AUX MISES À JOUR ---
        try {
            let hasChanges = false;
            let successMessages = [];

            // A. Mise à jour du mot de passe (si demandé)
            const newPassword = document.getElementById('new-password').value;
            if (newPassword) {
                if (newPassword !== document.getElementById('confirm-password').value) {
                    throw new Error("Les nouveaux mots de passe ne correspondent pas.");
                }
                const { error } = await supabaseClient.auth.updateUser({ password: newPassword });
                if (error) throw new Error("Mise à jour du mot de passe échouée: " + error.message);
                successMessages.push("Mot de passe mis à jour.");
                hasChanges = true;
            }

            // B. Téléversement de la photo (si sélectionnée)
            let newPhotoUrl = null;
            if (photoInput.files[0]) {
                const file = photoInput.files[0];
                const filePath = `${user.id}/${Date.now()}-${file.name}`;
                const { error } = await supabaseClient.storage.from('avatars').upload(filePath, file);
                if (error) throw new Error("Téléversement de l'image échoué: " + error.message);
                const { data } = supabaseClient.storage.from('avatars').getPublicUrl(filePath);
                newPhotoUrl = data.publicUrl;
                hasChanges = true;
            }

            // C. Mise à jour des informations textuelles
            const updateData = {};
            if (isBusiness) {
                const companyName = document.getElementById('company-name').value.trim();
                if (companyName) updateData.company_name = companyName;
                const phone = document.getElementById('phone-number').value.trim();
                if (phone) updateData.phone_number = phone;
                if (newPhotoUrl) updateData.logo_url = newPhotoUrl;
            } else {
                const firstName = document.getElementById('first-name').value.trim();
                if (firstName) updateData.first_name = firstName;
                const lastName = document.getElementById('last-name').value.trim();
                if (lastName) updateData.last_name = lastName;
                const phone = document.getElementById('phone-number').value.trim();
                if (phone) updateData.phone = phone;
                if (newPhotoUrl) updateData.photo = newPhotoUrl;
            }

            if (Object.keys(updateData).length > 0) {
                const tableName = isBusiness ? 'businesses' : 'profiles';
                const { error } = await supabaseClient.from(tableName).update(updateData).eq('id', user.id);
                if (error) throw new Error("Mise à jour du profil échouée: " + error.message);
                successMessages.push("Informations mises à jour.");
                hasChanges = true;
            }

            // --- ÉTAPE 3: AFFICHER LE RÉSULTAT FINAL ---
            if (!hasChanges) {
                showAlert(errorAlert, "Aucune modification n'a été fournie.");
            } else {
                showAlert(successAlert, "Profil mis à jour avec succès ! Redirection...");
                setTimeout(() => { window.location.href = 'profile.html'; }, 2000);
            }

        } catch (error) {
            showAlert(errorAlert, error.message);
        } finally {
            toggleSpinner(false);
        }
    });
});
