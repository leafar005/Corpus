import 'package:flutter/material.dart';

/// Resultado devuelto al confirmar el diálogo de creación/edición de colección.
typedef GroupFormResult = ({String name, String description, bool isRanked});

/// Diálogo reutilizable para crear o editar una colección de juegos.
class GroupFormDialog extends StatefulWidget {
  const GroupFormDialog({
    super.key,
    required this.title,
    required this.confirmLabel,
    this.initialName = '',
    this.initialDescription = '',
    this.initialIsRanked = false,
    this.nameHintText,
    this.rankedSubtitle =
        'Los juegos tendrán un número de posición (#1, #2…)',
  });

  final String title;
  final String confirmLabel;
  final String initialName;
  final String initialDescription;
  final bool initialIsRanked;
  final String? nameHintText;
  final String rankedSubtitle;

  @override
  State<GroupFormDialog> createState() => _GroupFormDialogState();
}

class _GroupFormDialogState extends State<GroupFormDialog> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _nameController;
  late final TextEditingController _descController;
  late bool _isRanked;

  @override
  void initState() {
    super.initState();
    _nameController = TextEditingController(text: widget.initialName);
    _descController = TextEditingController(text: widget.initialDescription);
    _isRanked = widget.initialIsRanked;
  }

  @override
  void dispose() {
    _nameController.dispose();
    _descController.dispose();
    super.dispose();
  }

  void _submit() {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    Navigator.pop<GroupFormResult>(context, (
      name: _nameController.text.trim(),
      description: _descController.text.trim(),
      isRanked: _isRanked,
    ));
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text(widget.title),
      content: Form(
        key: _formKey,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextFormField(
              controller: _nameController,
              autofocus: true,
              textInputAction: TextInputAction.next,
              decoration: InputDecoration(
                labelText: 'Nombre',
                hintText: widget.nameHintText,
                border: const OutlineInputBorder(),
              ),
              validator: (v) {
                if (v == null || v.trim().isEmpty) {
                  return 'El nombre es obligatorio';
                }
                return null;
              },
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _descController,
              decoration: const InputDecoration(
                labelText: 'Descripción (opcional)',
                border: OutlineInputBorder(),
              ),
              maxLines: 2,
            ),
            const SizedBox(height: 12),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Colección rankeada'),
              subtitle: Text(
                widget.rankedSubtitle,
                style: const TextStyle(fontSize: 12),
              ),
              value: _isRanked,
              onChanged: (v) => setState(() => _isRanked = v),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancelar'),
        ),
        FilledButton(
          onPressed: _submit,
          child: Text(widget.confirmLabel),
        ),
      ],
    );
  }
}
