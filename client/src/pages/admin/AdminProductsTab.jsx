import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Upload, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { apiRequest } from '../../lib/api';
import { formatMoney } from '../../lib/format';

export default function AdminProductsTab() {
  const { settings, notify, refreshBootstrap } = useStore();
  const [subTab, setSubTab] = useState('products');
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [options, setOptions] = useState([]);
  const [editing, setEditing] = useState(null);
  const [uploading, setUploading] = useState(false);

  const [newCatName, setNewCatName] = useState('');
  const [newOpt, setNewOpt] = useState({ option_type: 'flavour', label: '', price_delta: 0, price_multiplier: 1 });

  const loadAll = async () => {
    try {
      const [p, c, o] = await Promise.all([
        apiRequest('/admin/products', { auth: true }),
        apiRequest('/admin/categories', { auth: true }),
        apiRequest('/admin/customization-options', { auth: true })
      ]);
      setProducts(p);
      setCategories(c);
      setOptions(o);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openNewProduct = () => {
    setEditing({
      isNew: true,
      name: '',
      category_id: categories[0]?.id || '',
      short_description: '',
      description: '',
      base_price: 950,
      image_url: '/images/cat-nye-special.jpg',
      unit_label: '0.5 KG',
      is_customizable: true,
      available_sizes: '0.5 KG, 1 KG, 1.5 KG, 2 KG',
      available_stock: 20,
      availability_status: 'available',
      is_featured: false,
      is_active: true
    });
  };

  const openEditProduct = (p) => {
    setEditing({
      ...p,
      isNew: false,
      available_sizes: Array.isArray(p.available_sizes) ? p.available_sizes.join(', ') : ''
    });
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await apiRequest('/admin/upload', { method: 'POST', auth: true, body: fd, isFormData: true });
      setEditing((prev) => ({ ...prev, image_url: res.url }));
      notify('Image uploaded successfully!');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  const saveProduct = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...editing,
        base_price: Number(editing.base_price),
        available_stock: Number(editing.available_stock),
        available_sizes: editing.available_sizes.split(',').map((s) => s.trim()).filter(Boolean)
      };
      if (editing.isNew) {
        await apiRequest('/admin/products', { method: 'POST', auth: true, body: payload });
        notify('Product added!');
      } else {
        await apiRequest(`/admin/products/${editing.id}`, { method: 'PUT', auth: true, body: payload });
        notify('Product updated!');
      }
      setEditing(null);
      loadAll();
      refreshBootstrap();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const deleteProduct = async (id) => {
    if (!window.confirm('Delete this product permanently?')) return;
    try {
      await apiRequest(`/admin/products/${id}`, { method: 'DELETE', auth: true });
      notify('Product deleted.');
      loadAll();
      refreshBootstrap();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const addCategory = async (e) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      await apiRequest('/admin/categories', { method: 'POST', auth: true, body: { name: newCatName.trim(), sort_order: categories.length + 1 } });
      setNewCatName('');
      notify('Category created!');
      loadAll();
      refreshBootstrap();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const deleteCategory = async (id) => {
    if (!window.confirm('Delete this category?')) return;
    try {
      await apiRequest(`/admin/categories/${id}`, { method: 'DELETE', auth: true });
      notify('Category deleted.');
      loadAll();
      refreshBootstrap();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const addOption = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/customization-options', { method: 'POST', auth: true, body: newOpt });
      setNewOpt({ option_type: newOpt.option_type, label: '', price_delta: 0, price_multiplier: 1 });
      notify('Customization option added!');
      loadAll();
      refreshBootstrap();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const updateOptionPrice = async (opt, field, value) => {
    try {
      await apiRequest(`/admin/customization-options/${opt.id}`, {
        method: 'PUT',
        auth: true,
        body: { ...opt, [field]: field === 'is_active' ? value : Number(value) }
      });
      notify('Customization pricing updated.');
      loadAll();
      refreshBootstrap();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <div className="pill-bar">
          <button className={`pill ${subTab === 'products' ? 'active' : ''}`} onClick={() => setSubTab('products')}>Products ({products.length})</button>
          <button className={`pill ${subTab === 'categories' ? 'active' : ''}`} onClick={() => setSubTab('categories')}>Categories ({categories.length})</button>
          <button className={`pill ${subTab === 'customizations' ? 'active' : ''}`} onClick={() => setSubTab('customizations')}>Customization Pricing ({options.length})</button>
        </div>

        {subTab === 'products' && (
          <button className="btn btn-gold btn-sm" onClick={openNewProduct}>
            <Plus size={15} /> Add Product
          </button>
        )}
      </div>

      {subTab === 'products' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Availability</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <img src={p.image_url || '/images/cat-nye-special.jpg'} alt={p.name} style={{ width: 46, height: 46, borderRadius: 10, objectFit: 'cover' }} />
                        <div>
                          <strong>{p.name}</strong>
                          <div style={{ fontSize: 11.5, color: 'var(--choco-light)' }}>{p.unit_label} {p.is_featured ? '• Featured' : ''}</div>
                        </div>
                      </div>
                    </td>
                    <td>{p.category_name}</td>
                    <td><strong>{formatMoney(p.base_price, settings.currency_symbol)}</strong></td>
                    <td>{p.available_stock}</td>
                    <td><span className={`badge ${p.availability_status === 'sold_out' ? 'badge-danger' : p.availability_status === 'low_stock' ? 'badge-warning' : 'badge-success'}`}>{p.availability_status}</span></td>
                    <td><span className={`badge ${p.is_active ? 'badge-success' : 'badge-danger'}`}>{p.is_active ? 'Active' : 'Hidden'}</span></td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="icon-btn" onClick={() => openEditProduct(p)} title="Edit"><Pencil size={14} /></button>
                        <button className="icon-btn" onClick={() => deleteProduct(p.id)} title="Delete" style={{ color: 'var(--danger-text)' }}><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'categories' && (
        <div className="card">
          <form onSubmit={addCategory} style={{ display: 'flex', gap: 10, marginBottom: 18 }}>
            <input className="input" placeholder="New category name…" value={newCatName} onChange={(e) => setNewCatName(e.target.value)} required />
            <button className="btn btn-gold" type="submit"><Plus size={15} /> Add Category</button>
          </form>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Name</th><th>Slug</th><th>Products</th><th>Action</th></tr></thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.name}</strong></td>
                    <td><code>{c.slug}</code></td>
                    <td>{c.product_count}</td>
                    <td><button className="btn btn-danger btn-sm" onClick={() => deleteCategory(c.id)}>Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'customizations' && (
        <div className="card">
          <form onSubmit={addOption} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 20 }}>
            <select className="select" style={{ width: 150 }} value={newOpt.option_type} onChange={(e) => setNewOpt((p) => ({ ...p, option_type: e.target.value }))}>
              <option value="weight">Weight</option>
              <option value="flavour">Flavour</option>
              <option value="diet">Egg / Eggless</option>
              <option value="cream">Cream Type</option>
              <option value="decoration">Decoration</option>
            </select>
            <input className="input" style={{ flex: '1 1 200px' }} placeholder="Option label…" required value={newOpt.label} onChange={(e) => setNewOpt((p) => ({ ...p, label: e.target.value }))} />
            <input className="input" type="number" step="0.01" style={{ width: 120 }} placeholder="Extra ₹" value={newOpt.price_delta} onChange={(e) => setNewOpt((p) => ({ ...p, price_delta: e.target.value }))} />
            <input className="input" type="number" step="0.05" style={{ width: 120 }} placeholder="Multiplier" value={newOpt.price_multiplier} onChange={(e) => setNewOpt((p) => ({ ...p, price_multiplier: e.target.value }))} />
            <button className="btn btn-gold" type="submit"><Plus size={15} /> Add</button>
          </form>

          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Type</th><th>Label</th><th>Extra Charge ({settings.currency_symbol})</th><th>Price Multiplier</th><th>Active</th></tr></thead>
              <tbody>
                {options.map((opt) => (
                  <tr key={opt.id}>
                    <td><span className="badge badge-gold">{opt.option_type}</span></td>
                    <td><strong>{opt.label}</strong></td>
                    <td>
                      <input
                        className="input"
                        type="number"
                        step="1"
                        style={{ width: 110, padding: '6px 10px' }}
                        defaultValue={opt.price_delta}
                        onBlur={(e) => {
                          if (Number(e.target.value) !== opt.price_delta) updateOptionPrice(opt, 'price_delta', e.target.value);
                        }}
                      />
                    </td>
                    <td>
                      <input
                        className="input"
                        type="number"
                        step="0.05"
                        style={{ width: 100, padding: '6px 10px' }}
                        defaultValue={opt.price_multiplier}
                        onBlur={(e) => {
                          if (Number(e.target.value) !== opt.price_multiplier) updateOptionPrice(opt, 'price_multiplier', e.target.value);
                        }}
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        checked={opt.is_active}
                        onChange={(e) => updateOptionPrice(opt, 'is_active', e.target.checked)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Product Add/Edit Modal */}
      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <h3>{editing.isNew ? 'Add New Product' : `Edit: ${editing.name}`}</h3>
              <button className="icon-btn" onClick={() => setEditing(null)}><X size={18} /></button>
            </div>

            <form onSubmit={saveProduct} className="form-grid">
              <div className="form-group">
                <label className="form-label">Product Name *</label>
                <input className="input" required value={editing.name} onChange={(e) => setEditing((p) => ({ ...p, name: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Category *</label>
                <select className="select" required value={editing.category_id} onChange={(e) => setEditing((p) => ({ ...p, category_id: Number(e.target.value) }))}>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Base Price ({settings.currency_symbol}) *</label>
                <input className="input" type="number" step="0.01" min="1" required value={editing.base_price} onChange={(e) => setEditing((p) => ({ ...p, base_price: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Unit Label</label>
                <input className="input" value={editing.unit_label} onChange={(e) => setEditing((p) => ({ ...p, unit_label: e.target.value }))} placeholder="0.5 KG or Box of 6" />
              </div>
              <div className="form-group">
                <label className="form-label">Available Stock</label>
                <input className="input" type="number" min="0" value={editing.available_stock} onChange={(e) => setEditing((p) => ({ ...p, available_stock: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Availability Status</label>
                <select className="select" value={editing.availability_status} onChange={(e) => setEditing((p) => ({ ...p, availability_status: e.target.value }))}>
                  <option value="available">Available</option>
                  <option value="low_stock">Low Stock</option>
                  <option value="sold_out">Sold Out</option>
                </select>
              </div>
              <div className="form-group full">
                <label className="form-label">Available Sizes (comma separated)</label>
                <input className="input" value={editing.available_sizes} onChange={(e) => setEditing((p) => ({ ...p, available_sizes: e.target.value }))} placeholder="0.5 KG, 1 KG, 1.5 KG, 2 KG" />
              </div>
              <div className="form-group full">
                <label className="form-label">Short Description</label>
                <input className="input" value={editing.short_description || ''} onChange={(e) => setEditing((p) => ({ ...p, short_description: e.target.value }))} />
              </div>
              <div className="form-group full">
                <label className="form-label">Full Description</label>
                <textarea className="textarea" value={editing.description || ''} onChange={(e) => setEditing((p) => ({ ...p, description: e.target.value }))} />
              </div>
              <div className="form-group full">
                <label className="form-label">Product Image</label>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                  {editing.image_url && <img src={editing.image_url} alt="preview" style={{ width: 64, height: 64, borderRadius: 12, objectFit: 'cover' }} />}
                  <input className="input" style={{ flex: 1 }} value={editing.image_url || ''} onChange={(e) => setEditing((p) => ({ ...p, image_url: e.target.value }))} placeholder="/images/... or /uploads/..." />
                  <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={14} /> {uploading ? 'Uploading…' : 'Upload File'}
                    <input type="file" accept="image/*" hidden onChange={handleImageUpload} />
                  </label>
                </div>
              </div>
              <div className="form-group full" style={{ flexDirection: 'row', gap: 20, flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', gap: 7, alignItems: 'center', fontSize: 13.5 }}><input type="checkbox" checked={editing.is_customizable} onChange={(e) => setEditing((p) => ({ ...p, is_customizable: e.target.checked }))} /> Customizable Cake</label>
                <label style={{ display: 'flex', gap: 7, alignItems: 'center', fontSize: 13.5 }}><input type="checkbox" checked={editing.is_featured} onChange={(e) => setEditing((p) => ({ ...p, is_featured: e.target.checked }))} /> Featured on Home</label>
                <label style={{ display: 'flex', gap: 7, alignItems: 'center', fontSize: 13.5 }}><input type="checkbox" checked={editing.is_active} onChange={(e) => setEditing((p) => ({ ...p, is_active: e.target.checked }))} /> Enabled / Visible</label>
              </div>
              <div className="form-group full" style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-outline" onClick={() => setEditing(null)}>Cancel</button>
                <button type="submit" className="btn btn-gold">Save Product</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
