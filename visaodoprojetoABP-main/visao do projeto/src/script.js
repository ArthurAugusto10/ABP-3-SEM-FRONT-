document.addEventListener('DOMContentLoaded', () => {

    // --- REFERÊNCIAS AOS ELEMENTOS DO HTML ---
    const satelliteSelect = document.getElementById('satelite-select');
    const filterForm = document.querySelector('.filter-form');
    const resultsList = document.getElementById('search-results-list');
    const latDisplay = document.getElementById('lat-display');
    const lonDisplay = document.getElementById('lon-display');
    const mapInfoBox = document.getElementById('map-info-box');

    const API_URL = 'http://localhost:3000';

    // --- INICIALIZAÇÃO DO MAPA LEAFLET ---
    const map = L.map('map').setView([-14.235, -51.925], 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);

    let selectedCoords = null;
    let mapMarker = null;

    // --- LÓGICA DO MAPA ---
    map.on('click', (e) => {
        selectedCoords = e.latlng;
        latDisplay.textContent = `LAT: ${selectedCoords.lat.toFixed(4)}`;
        lonDisplay.textContent = `LON: ${selectedCoords.lng.toFixed(4)}`;
        if (mapMarker) map.removeLayer(mapMarker);
        mapMarker = L.marker([selectedCoords.lat, selectedCoords.lng]).addTo(map);
        resultsList.innerHTML = `<p>Ponto selecionado! Preencha os filtros e clique em "Buscar Dados".</p>`
    });

    // --- FUNÇÃO PARA BUSCAR E EXIBIR DETALHES DE UM ITEM (MODIFICADA) ---
    async function fetchAndDisplayItemDetails(collectionId, itemId) {
        mapInfoBox.classList.remove('hidden');
        mapInfoBox.innerHTML = '<p>Carregando detalhes...</p>';
        
        try {
            const response = await fetch(`${API_URL}/stac-item-details?collection=${collectionId}&itemId=${itemId}`);
            if (!response.ok) throw new Error('Falha ao buscar detalhes do item.');
            
            const itemDetails = await response.json();
            
            const thumbnailUrl = itemDetails.assets.thumbnail?.href;
            const itemDate = new Date(itemDetails.properties.datetime).toLocaleDateString('pt-BR');

            // Constrói o HTML com os detalhes E O NOVO BOTÃO DE DOWNLOAD
            let detailsHtml = `
                ${thumbnailUrl ? `<img src="${thumbnailUrl}" alt="Pré-visualização">` : ''}
                <h4>${itemDetails.collection}</h4>
                <p><strong>ID:</strong> ${itemDetails.id}</p>
                <p><strong>Data:</strong> ${itemDate}</p>
                <p><strong>Nuvens:</strong> ${itemDetails.properties['eo:cloud_cover']?.toFixed(2) ?? 'N/A'}%</p>
                <button id="download-item-btn" class="download-button">
                    <i class="fas fa-download"></i> Baixar Dados (.json)
                </button>
            `;
            
            mapInfoBox.innerHTML = detailsHtml;

            // --- LÓGICA DO DOWNLOAD ---
            // Adiciona o evento de clique ao botão recém-criado
            document.getElementById('download-item-btn').addEventListener('click', () => {
                // Converte o objeto de detalhes completo para uma string JSON formatada
                const jsonData = JSON.stringify(itemDetails, null, 2);
                
                // Cria um Blob (objeto binário) com os dados JSON
                const blob = new Blob([jsonData], { type: 'application/json' });
                
                // Cria uma URL temporária para o Blob
                const url = URL.createObjectURL(blob);
                
                // Cria um link <a> invisível para iniciar o download
                const a = document.createElement('a');
                a.href = url;
                a.download = `${itemDetails.id}.json`; // Define o nome do arquivo
                document.body.appendChild(a); // Adiciona o link ao corpo do documento
                a.click(); // Simula o clique no link para iniciar o download
                
                // Limpa a URL e remove o link após o clique
                URL.revokeObjectURL(url);
                document.body.removeChild(a);
            });

        } catch (error) {
            console.error('Erro ao buscar detalhes:', error);
            mapInfoBox.innerHTML = `<p>Erro ao carregar detalhes. Tente novamente.</p>`;
        }
    }

    // --- FUNÇÃO PARA EXIBIR OS RESULTADOS DA BUSCA (sem alteração) ---
    function displayResults(features) {
        resultsList.innerHTML = '';
        if (!features || features.length === 0) {
            resultsList.innerHTML = '<p>Nenhum resultado encontrado.</p>';
            return;
        }

        features.forEach(feature => {
            const resultItem = document.createElement('div');
            resultItem.className = 'result-item';
            const cloudCover = feature.cloud_cover !== undefined && feature.cloud_cover !== null
                ? `${feature.cloud_cover.toFixed(2)}%` : 'N/A';
            
            resultItem.innerHTML = `
                <div class="img-placeholder">IMG</div>
                <div class="result-info">
                    <strong>${feature.collection}</strong>
                    <small>Nuvens: ${cloudCover}</small>
                    <small>Data: ${feature.date}</small>
                </div>
            `;

            resultItem.addEventListener('click', () => {
                document.querySelectorAll('.result-item.selected').forEach(el => el.classList.remove('selected'));
                resultItem.classList.add('selected');
                fetchAndDisplayItemDetails(feature.collection, feature.id);
            });

            resultsList.appendChild(resultItem);
        });
    }

    // --- FUNÇÃO PARA CARREGAR AS COLEÇÕES (sem alteração) ---
    async function loadCollections() {
        try {
            const response = await fetch(`${API_URL}/collections`);
            if (!response.ok) throw new Error('Falha ao carregar coleções.');
            const collections = await response.json();
            satelliteSelect.innerHTML = '<option value="todos">Todos os Satélites</option>';
            collections.forEach(collection => {
                const option = document.createElement('option');
                option.value = collection.id;
                option.textContent = collection.title;
                satelliteSelect.appendChild(option);
            });
        } catch (error) { console.error('Erro:', error); alert('Não foi possível carregar satélites.'); }
    }
    
    // --- EVENT LISTENER DO FORMULÁRIO (sem alteração) ---
    filterForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (!selectedCoords) {
            alert("Selecione um ponto no mapa.");
            return;
        }
        mapInfoBox.classList.add('hidden');
        let collectionsToSend = satelliteSelect.value === 'todos'
            ? Array.from(satelliteSelect.options).slice(1).map(opt => opt.value)
            : [satelliteSelect.value];
        const searchPayload = {
            latitude: selectedCoords.lat,
            longitude: selectedCoords.lng,
            collections: collectionsToSend,
            startDate: document.getElementById('start-date').value,
            endDate: document.getElementById('end-date').value
        };
        resultsList.innerHTML = '<p>Buscando dados...</p>';
        try {
            const response = await fetch(`${API_URL}/stac-search`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(searchPayload)
            });
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.message || 'Falha na busca.');
            }
            const searchResults = await response.json();
            displayResults(searchResults);
        } catch (error) {
            console.error('Erro na busca STAC:', error);
            resultsList.innerHTML = `<p>Ocorreu um erro: ${error.message}</p>`;
        }
    });

    loadCollections();
});