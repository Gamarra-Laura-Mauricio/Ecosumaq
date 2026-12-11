# Matriz de endpoints — EcoSumaq V2
Base: `http://localhost:4000/api`. Los endpoints protegidos requieren `Authorization: Bearer <token>`.

| Método | Endpoint | Acceso | Descripción |
|---|---|---|---|
| GET | `/health` | Público | Estado de API e integraciones |
| POST | `/auth/register` | Público | Registrar comprador/proveedor |
| POST | `/auth/login` | Público | Iniciar sesión y obtener JWT |
| GET | `/auth/me` | Autenticado | Consultar usuario actual |
| GET | `/users` | ADMIN | Listar usuarios |
| GET | `/users/:id` | ADMIN | Consultar usuario |
| PATCH | `/users/:id/status` | ADMIN | Activar/desactivar usuario |
| DELETE | `/users/:id` | ADMIN | Desactivar usuario |
| GET | `/categories` | Público | Listar categorías |
| GET | `/categories/:id` | Público | Consultar categoría |
| POST | `/categories` | ADMIN | Crear categoría |
| PUT | `/categories/:id` | ADMIN | Actualizar categoría |
| DELETE | `/categories/:id` | ADMIN | Eliminar categoría si no tiene productos |
| GET | `/products` | Público | Listar y filtrar productos |
| GET | `/products/:id` | Público | Consultar producto |
| POST | `/products` | PROVEEDOR/ADMIN | Crear producto |
| PUT | `/products/:id` | PROVEEDOR/ADMIN | Reemplazar datos del producto |
| PATCH | `/products/:id` | PROVEEDOR/ADMIN | Modificar parcialmente (campos enviados) |
| DELETE | `/products/:id` | PROVEEDOR/ADMIN | Eliminar producto propio o administrar |
| GET | `/providers` | Público | Listar proveedores |
| GET | `/providers/me` | PROVEEDOR | Consultar perfil propio |
| PUT | `/providers/me` | PROVEEDOR | Actualizar perfil y datos Yape |
| GET | `/providers/:id/payment-details` | Público | Consultar instrucciones/datos de pago |
| PATCH | `/providers/:id/verification` | ADMIN | Verificar proveedor |
| GET | `/orders` | Autenticado | Listar pedidos según rol |
| GET | `/orders/:id` | Autenticado | Consultar pedido propio/relacionado |
| POST | `/orders` | COMPRADOR | Crear pedido de un solo proveedor |
| PATCH | `/orders/:id/status` | PROVEEDOR/ADMIN | Actualizar estado del pedido |
| PATCH | `/orders/:id/payment` | PROVEEDOR/ADMIN | Validar/observar pago Yape manualmente |
| GET | `/admin/summary` | ADMIN | Resumen de indicadores |
| GET | `/reviews` | Autenticado | Listar calificaciones |
| POST | `/reviews` | COMPRADOR | Calificar pedido entregado |
| GET | `/weather?latitude=-13.53&longitude=-71.96` | Público | Consultar Open-Meteo |
| GET | `/maps/geocode?q=Cusco` | Público | Buscar ubicación en Nominatim |
| GET | `/maps/config` | Público | Configuración de teselas OpenFreeMap |
| POST | `/notifications/test` | ADMIN | Enviar correo de prueba mediante Resend |

## Códigos HTTP
`200` consulta/actualización, `201` creación, `400` validación, `401` falta/invalidación de token, `403` rol sin permiso, `404` recurso inexistente, `409` conflicto de negocio, `500` error inesperado y `503` integración de correo no configurada.

## Parámetros de consulta
`GET /products?search=tomate&category=cat-1&available=true` permite buscar y filtrar. Parámetros `:id` identifican recursos; el cuerpo JSON se utiliza en POST/PUT/PATCH.

| GET | `/api/maps/places` | Público | Busca establecimientos gastronómicos OSM mediante Overpass (latitud, longitud y radio opcionales). |
