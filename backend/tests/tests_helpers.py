class FakeResponse:
    def __init__(self, data, status=200, headers=None):
        self._data = data
        self.status_code = status
        self.headers = headers or {}
        self.ok = 200 <= status < 300
        self.text = str(data)

    def json(self):
        return self._data


class FakeGitHub:
    """Stands in for requests.request: routes are registered by method and API path."""

    def __init__(self):
        self.routes = {}
        self.calls = []

    def add(self, path, data, status=200, headers=None, method="GET"):
        self.routes[(method, path)] = (data, status, headers)

    def request(self, method, url, headers=None, params=None, json=None, timeout=None):
        path = url.replace("https://api.github.com", "")
        self.calls.append({"method": method, "path": path, "headers": headers or {}, "params": params or {}, "json": json})
        if (method, path) not in self.routes:
            return FakeResponse({"message": "Not Found"}, 404)
        data, status, extra = self.routes[(method, path)]
        if callable(data):
            data = data(json if method != "GET" else params or {})
        return FakeResponse(data, status, extra)
