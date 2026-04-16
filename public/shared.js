window.quickChat = {
  storageKeys: {
    token: "quick-chat-token",
    favorites: "quick-chat-favorites",
    currentRoom: "quick-chat-current-room",
  },

  getToken() {
    return localStorage.getItem(this.storageKeys.token) || "";
  },

  setToken(token) {
    localStorage.setItem(this.storageKeys.token, token);
  },

  clearSession() {
    localStorage.removeItem(this.storageKeys.token);
    localStorage.removeItem(this.storageKeys.currentRoom);
  },

  getFavorites() {
    try {
      return JSON.parse(localStorage.getItem(this.storageKeys.favorites) || "[]");
    } catch {
      return [];
    }
  },

  setFavorites(favorites) {
    localStorage.setItem(this.storageKeys.favorites, JSON.stringify(favorites));
  },

  setCurrentRoom(room) {
    localStorage.setItem(this.storageKeys.currentRoom, JSON.stringify(room));
  },

  getCurrentRoom() {
    try {
      return JSON.parse(localStorage.getItem(this.storageKeys.currentRoom) || "null");
    } catch {
      return null;
    }
  },

  async api(path, options = {}) {
    const response = await fetch(path, {
      headers: {
        "Content-Type": "application/json",
        ...(this.getToken() ? { Authorization: `Bearer ${this.getToken()}` } : {}),
        ...(options.headers || {}),
      },
      ...options,
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Request failed");
    }
    return data;
  },
};
